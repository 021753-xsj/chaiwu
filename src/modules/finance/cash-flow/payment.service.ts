import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { FinanceCoreService } from '../finance-core/finance-core.service';
import { AuditService } from '../audit/audit.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { QueryPaymentDto } from './dto/query-payment.dto';
import { PaymentStatus, PaymentMethod } from '@prisma/client';

@Injectable()
export class PaymentService {
  constructor(
    private prisma: PrismaService,
    private financeCore: FinanceCoreService,
    private audit: AuditService,
  ) {}

  async create(dto: CreatePaymentDto, userId: string) {
    const paymentNo = await this.financeCore.generateBusinessNo('PAY');

    const account = await this.prisma.bankAccount.findUnique({
      where: { id: dto.bankAccountId },
    });
    if (!account) throw new NotFoundException('银行账户不存在');

    return this.prisma.payment.create({
      data: {
        paymentNo,
        sourceType: dto.sourceType as any,
        sourceId: dto.sourceId,
        payeeName: dto.payeeName,
        payeeAccountNo: dto.payeeAccountNo,
        payeeBank: dto.payeeBank,
        amount: dto.amount,
        currencyCode: dto.currencyCode || account.currencyCode,
        bankAccountId: dto.bankAccountId,
        paymentMethod: (dto.paymentMethod as PaymentMethod) || PaymentMethod.ONLINE_BANK,
        status: PaymentStatus.PENDING,
        purpose: dto.purpose,
        plannedDate: dto.plannedDate ? new Date(dto.plannedDate) : undefined,
        remark: dto.remark,
        createdBy: userId,
      },
      include: { bankAccount: { select: { accountName: true, accountNo: true } } },
    });
  }

  async findAll(query: QueryPaymentDto) {
    const { status, sourceType, keyword, page = 1, pageSize = 10 } = query;
    const where: any = { deletedAt: null };

    if (status) where.status = status;
    if (sourceType) where.sourceType = sourceType;
    if (keyword) {
      where.OR = [
        { paymentNo: { contains: keyword } },
        { payeeName: { contains: keyword } },
      ];
    }

    const [list, total] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { bankAccount: { select: { id: true, accountName: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.payment.count({ where }),
    ]);

    return { list, total, page, pageSize };
  }

  async findOne(id: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id },
      include: { bankAccount: { select: { id: true, accountName: true, accountNo: true } } },
    });
    if (!payment || payment.deletedAt) throw new NotFoundException('付款单不存在');
    return payment;
  }

  /**
   * 执行付款（事务内：更新余额 + 记录流水 + 更新状态）
   * 核心资金操作，保证数据一致性
   */
  async executePayment(id: string, userId: string) {
    const payment = await this.findOne(id);

    if (payment.status !== PaymentStatus.PENDING) {
      throw new BadRequestException('只有待付款状态的付款单可以执行');
    }

    return this.prisma.$transaction(async (tx) => {
      // 1. 获取银行账户
      const account = await tx.bankAccount.findUnique({
        where: { id: payment.bankAccountId },
      });
      if (!account) throw new NotFoundException('银行账户不存在');

      const balanceBefore = Number(account.balance);
      const amount = Number(payment.amount);
      const balanceAfter = balanceBefore - amount;

      // 2. 余额检查（乐观锁：通过条件更新防止并发扣款）
      if (balanceAfter < 0) {
        throw new BadRequestException('银行账户余额不足');
      }

      const accountUpdate = await tx.bankAccount.updateMany({
        where: { id: account.id, balance: account.balance }, // 并发安全：余额未变动时才更新
        data: { balance: balanceAfter },
      });
      if (accountUpdate.count === 0) {
        throw new BadRequestException('账户余额已被其他操作变更，请刷新后重试');
      }

      // 3. 记录流水
      await tx.cashFlowRecord.create({
        data: {
          bankAccountId: account.id,
          transactionType: 'EXPENSE',
          amount: payment.amount,
          currencyCode: payment.currencyCode,
          balanceBefore,
          balanceAfter,
          transactionDate: new Date(),
          description: `付款: ${payment.payeeName} - ${payment.purpose || ''}`,
          sourceType: 'PAYMENT',
          sourceId: payment.id,
          createdBy: userId,
        },
      });

      // 4. 更新付款状态
      const paymentUpdate = await tx.payment.update({
        where: { id },
        data: {
          status: PaymentStatus.PAID,
          paidAt: new Date(),
        },
      });

      await this.audit.log({
        action: 'PAY',
        entityType: 'PAYMENT',
        entityId: id,
        entityNo: payment.paymentNo,
        snapshotBefore: { status: 'PENDING', balance: balanceBefore },
        snapshotAfter: { status: 'PAID', balance: balanceAfter },
      }, tx);

      return paymentUpdate;
    });
  }

  async cancel(id: string) {
    const payment = await this.findOne(id);
    if (payment.status !== PaymentStatus.PENDING) {
      throw new BadRequestException('只有待付款状态的付款单可以取消');
    }

    return this.prisma.payment.update({
      where: { id },
      data: { status: PaymentStatus.CANCELLED },
    });
  }
}
