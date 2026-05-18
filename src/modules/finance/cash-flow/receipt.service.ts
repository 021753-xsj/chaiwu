import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { FinanceCoreService } from '../finance-core/finance-core.service';
import { CreateReceiptDto } from './dto/create-receipt.dto';

@Injectable()
export class ReceiptService {
  constructor(
    private prisma: PrismaService,
    private financeCore: FinanceCoreService,
  ) {}

  async create(dto: CreateReceiptDto, userId: string) {
    const receiptNo = await this.financeCore.generateBusinessNo('RCP');

    return this.prisma.$transaction(async (tx) => {
      const receipt = await tx.receipt.create({
        data: {
          receiptNo,
          sourceType: dto.sourceType,
          sourceId: dto.sourceId,
          payerName: dto.payerName,
          amount: dto.amount,
          currencyCode: dto.currencyCode || 'CNY',
          bankAccountId: dto.bankAccountId,
          receivedAt: dto.receivedAt ? new Date(dto.receivedAt) : undefined,
          transactionNo: dto.transactionNo,
          remark: dto.remark,
          createdBy: userId,
        },
      });

      // 确认收款 → 记录流水并更新余额
      if (dto.receivedAt) {
        const account = await tx.bankAccount.findUnique({ where: { id: dto.bankAccountId } });
        if (account) {
          const balanceBefore = Number(account.balance);
          const balanceAfter = balanceBefore + Number(dto.amount);

          await tx.cashFlowRecord.create({
            data: {
              bankAccountId: dto.bankAccountId,
              transactionType: 'INCOME',
              amount: dto.amount,
              currencyCode: dto.currencyCode || 'CNY',
              balanceBefore,
              balanceAfter,
              transactionDate: new Date(dto.receivedAt || new Date()),
              description: `收款: ${dto.payerName}`,
              sourceType: 'RECEIPT',
              sourceId: receipt.id,
              createdBy: userId,
            },
          });

          await tx.bankAccount.update({
            where: { id: dto.bankAccountId },
            data: { balance: balanceAfter },
          });

          await tx.receipt.update({
            where: { id: receipt.id },
            data: { status: 'CONFIRMED' },
          });
        }
      }

      return receipt;
    });
  }

  async findAll(page = 1, pageSize = 10) {
    const [list, total] = await Promise.all([
      this.prisma.receipt.findMany({
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { bankAccount: { select: { id: true, accountName: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.receipt.count({ where: { deletedAt: null } }),
    ]);

    return { list, total, page, pageSize };
  }

  async findOne(id: string) {
    const receipt = await this.prisma.receipt.findUnique({
      where: { id },
      include: { bankAccount: { select: { id: true, accountName: true } } },
    });
    if (!receipt || receipt.deletedAt) throw new NotFoundException('收款单不存在');
    return receipt;
  }

  async confirm(id: string) {
    const receipt = await this.findOne(id);
    if (receipt.status !== 'UNCONFIRMED') {
      throw new NotFoundException('收款单不是未确认状态');
    }

    return this.prisma.$transaction(async (tx) => {
      const account = await tx.bankAccount.findUnique({ where: { id: receipt.bankAccountId } });
      if (!account) throw new NotFoundException('银行账户不存在');

      const balanceBefore = Number(account.balance);
      const balanceAfter = balanceBefore + Number(receipt.amount);

      await tx.cashFlowRecord.create({
        data: {
          bankAccountId: receipt.bankAccountId,
          transactionType: 'INCOME',
          amount: receipt.amount,
          currencyCode: receipt.currencyCode,
          balanceBefore,
          balanceAfter,
          transactionDate: new Date(),
          description: `收款确认: ${receipt.payerName}`,
          sourceType: 'RECEIPT',
          sourceId: receipt.id,
          createdBy: 'SYSTEM',
        },
      });

      await tx.bankAccount.update({
        where: { id: receipt.bankAccountId },
        data: { balance: balanceAfter },
      });

      return tx.receipt.update({
        where: { id },
        data: { status: 'CONFIRMED', receivedAt: new Date() },
      });
    });
  }
}
