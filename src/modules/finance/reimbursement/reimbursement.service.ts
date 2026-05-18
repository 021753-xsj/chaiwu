import { Injectable, NotFoundException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { FinanceCoreService } from '../finance-core/finance-core.service';
import { AuditService } from '../audit/audit.service';
import { CreateReimbursementDto, ReimbursementItemDto, ReimbursementAttachmentDto } from './dto/create-reimbursement.dto';
import { UpdateReimbursementDto } from './dto/update-reimbursement.dto';
import { QueryReimbursementDto } from './dto/query-reimbursement.dto';
import { ReimbursementStatus } from '@prisma/client';
import { throwFinanceError, FINANCE_ERROR } from '../finance-core/constants/error-codes.constant';

@Injectable()
export class ReimbursementService {
  private readonly validTransitions: Record<ReimbursementStatus, ReimbursementStatus[]> = {
    [ReimbursementStatus.DRAFT]: [ReimbursementStatus.PENDING_APPROVAL, ReimbursementStatus.CANCELLED],
    [ReimbursementStatus.PENDING_APPROVAL]: [ReimbursementStatus.APPROVED, ReimbursementStatus.REJECTED, ReimbursementStatus.CANCELLED],
    [ReimbursementStatus.APPROVED]: [ReimbursementStatus.PENDING_PAYMENT, ReimbursementStatus.CANCELLED],
    [ReimbursementStatus.REJECTED]: [ReimbursementStatus.DRAFT, ReimbursementStatus.CANCELLED],
    [ReimbursementStatus.PENDING_PAYMENT]: [ReimbursementStatus.PAID, ReimbursementStatus.CANCELLED],
    [ReimbursementStatus.PAID]: [],
    [ReimbursementStatus.CANCELLED]: [],
  };

  constructor(
    private prisma: PrismaService,
    private financeCore: FinanceCoreService,
    private audit: AuditService,
  ) {}

  private assertTransition(current: ReimbursementStatus, next: ReimbursementStatus) {
    const allowed = this.validTransitions[current];
    if (!allowed || !allowed.includes(next)) {
      throwFinanceError(FINANCE_ERROR.REIMBURSEMENT_INVALID_STATUS);
    }
  }

  async create(dto: CreateReimbursementDto, userId: string) {
    const departmentId = await this.getUserDepartment(userId);
    const currencyCode = dto.currencyCode || 'CNY';

    // 计算本币金额（多币种转换）
    const itemsWithLocal = await this.computeLocalAmounts(dto.items, currencyCode);

    // 汇总总金额
    const totalAmount = itemsWithLocal.reduce((sum, item) => sum + item.localAmount, 0);

    const requestNo = await this.financeCore.generateBusinessNo('RB');

    return this.prisma.$transaction(async (tx) => {
      const reimbursement = await tx.reimbursement.create({
        data: {
          requestNo,
          applicantId: userId,
          departmentId,
          costCenterId: dto.costCenterId,
          projectId: dto.projectId,
          title: dto.title,
          description: dto.description,
          totalAmount,
          currencyCode,
          urgent: dto.urgent || false,
          status: ReimbursementStatus.DRAFT,
          createdBy: userId,
          items: {
            create: itemsWithLocal.map((item) => ({
              expenseType: item.expenseType,
              originalAmount: item.originalAmount,
              originalCurrency: item.originalCurrency || currencyCode,
              exchangeRate: item.exchangeRate || 1,
              localAmount: item.localAmount,
              receiptDate: new Date(item.receiptDate),
              description: item.description,
              invoiceId: item.invoiceId,
              projectId: item.projectId,
              quantity: item.quantity || null,
              unitPrice: item.unitPrice || null,
              billable: item.billable ?? true,
              sort: item.sort || 0,
            })),
          },
          attachments: dto.attachments?.length
            ? { create: dto.attachments }
            : undefined,
        },
        include: {
          items: true,
          attachments: true,
        },
      });

      await this.audit.log({
        action: 'CREATE',
        entityType: 'REIMBURSEMENT',
        entityId: reimbursement.id,
        entityNo: requestNo,
        snapshotAfter: { status: 'DRAFT', totalAmount: Number(totalAmount) },
      }, tx);

      return reimbursement;
    });
  }

  async findAll(query: QueryReimbursementDto, userId?: string) {
    const { status, applicantId, keyword, startDate, endDate, page = 1, pageSize = 10 } = query;
    const where: any = { deletedAt: null };

    if (status) where.status = status;
    if (applicantId) where.applicantId = applicantId;
    if (userId) where.applicantId = userId;
    if (keyword) {
      where.OR = [
        { title: { contains: keyword } },
        { requestNo: { contains: keyword } },
      ];
    }
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate) where.createdAt.lte = new Date(endDate);
    }

    const [list, total] = await Promise.all([
      this.prisma.reimbursement.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          items: true,
          _count: { select: { attachments: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.reimbursement.count({ where }),
    ]);

    return { list, total, page, pageSize };
  }

  async findOne(id: string) {
    const reimbursement = await this.prisma.reimbursement.findUnique({
      where: { id },
      include: {
        items: { orderBy: { sort: 'asc' } },
        attachments: true,
      },
    });

    if (!reimbursement || reimbursement.deletedAt) {
      throwFinanceError(FINANCE_ERROR.REIMBURSEMENT_NOT_FOUND);
    }
    return reimbursement;
  }

  async update(id: string, dto: UpdateReimbursementDto, userId: string) {
    const existing = await this.findOne(id);

    if (existing.status !== ReimbursementStatus.DRAFT) {
      throwFinanceError(FINANCE_ERROR.REIMBURSEMENT_INVALID_STATUS);
    }
    if (existing.applicantId !== userId) {
      throw new ForbiddenException('只能编辑自己的报销单');
    }

    const currencyCode = dto.currencyCode || existing.currencyCode;
    const items = dto.items;

    return this.prisma.$transaction(async (tx) => {
      // 如果有新的明细，先删除旧的再创建
      if (items) {
        const itemsWithLocal = await this.computeLocalAmounts(items as ReimbursementItemDto[], currencyCode);
        const totalAmount = itemsWithLocal.reduce((sum, item) => sum + item.localAmount, 0);

        await tx.reimbursementItem.deleteMany({ where: { reimbursementId: id } });

        const updated = await tx.reimbursement.update({
          where: { id },
          data: {
            title: dto.title,
            description: dto.description,
            costCenterId: dto.costCenterId,
            projectId: dto.projectId,
            totalAmount,
            currencyCode,
            urgent: dto.urgent,
            items: {
              create: itemsWithLocal.map((item) => ({
                expenseType: item.expenseType,
                originalAmount: item.originalAmount,
                originalCurrency: item.originalCurrency || currencyCode,
                exchangeRate: item.exchangeRate || 1,
                localAmount: item.localAmount,
                receiptDate: new Date(item.receiptDate),
                description: item.description,
                invoiceId: item.invoiceId,
                projectId: item.projectId,
                quantity: item.quantity || null,
                unitPrice: item.unitPrice || null,
                billable: item.billable ?? true,
              })),
            },
          },
          include: { items: true, attachments: true },
        });

        return updated;
      }

      // 只更新基本字段
      return tx.reimbursement.update({
        where: { id },
        data: {
          ...(dto.title && { title: dto.title }),
          ...(dto.description !== undefined && { description: dto.description }),
        },
        include: { items: true, attachments: true },
      });
    });
  }

  async remove(id: string, userId: string) {
    const existing = await this.findOne(id);

    if (existing.applicantId !== userId) {
      throw new ForbiddenException('只能删除自己的报销单');
    }
    if (existing.status !== ReimbursementStatus.DRAFT) {
      throwFinanceError(FINANCE_ERROR.REIMBURSEMENT_INVALID_STATUS);
    }

    await this.prisma.reimbursement.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  async submit(id: string, userId: string) {
    const reimbursement = await this.findOne(id);

    if (reimbursement.applicantId !== userId) {
      throw new ForbiddenException('只能提交自己的报销单');
    }

    this.assertTransition(reimbursement.status, ReimbursementStatus.PENDING_APPROVAL);

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.reimbursement.update({
        where: { id },
        data: { status: ReimbursementStatus.PENDING_APPROVAL },
        include: { items: true, attachments: true },
      });

      await this.audit.log({
        action: 'SUBMIT',
        entityType: 'REIMBURSEMENT',
        entityId: id,
        entityNo: reimbursement.requestNo,
        snapshotBefore: { status: 'DRAFT' },
        snapshotAfter: { status: 'PENDING_APPROVAL' },
      }, tx);

      return updated;
    });
  }

  async cancel(id: string, userId: string) {
    const reimbursement = await this.findOne(id);

    if (reimbursement.applicantId !== userId) {
      throw new ForbiddenException('只能撤销自己的报销单');
    }

    this.assertTransition(reimbursement.status, ReimbursementStatus.CANCELLED);

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.reimbursement.update({
        where: { id },
        data: { status: ReimbursementStatus.CANCELLED },
      });

      await this.audit.log({
        action: 'CANCEL',
        entityType: 'REIMBURSEMENT',
        entityId: id,
        entityNo: reimbursement.requestNo,
        snapshotBefore: { status: reimbursement.status },
        snapshotAfter: { status: 'CANCELLED' },
      }, tx);

      return updated;
    });
  }

  // ── 内部方法 ──

  private async computeLocalAmounts(
    items: ReimbursementItemDto[],
    defaultCurrency: string,
  ) {
    return Promise.all(items.map(async (item) => {
      const originalCurrency = item.originalCurrency || defaultCurrency;
      let exchangeRate = item.exchangeRate || 1;

      if (originalCurrency !== defaultCurrency && !item.exchangeRate) {
        try {
          const rate = await this.prisma.exchangeRate.findFirst({
            where: {
              fromCurrency: originalCurrency,
              toCurrency: defaultCurrency,
              effectiveDate: { lte: new Date(item.receiptDate) },
            },
            orderBy: { effectiveDate: 'desc' },
          });
          exchangeRate = rate ? Number(rate.rate) : 1;
        } catch {
          exchangeRate = 1;
        }
      }

      const localAmount = item.originalAmount * exchangeRate;

      return {
        ...item,
        originalCurrency,
        exchangeRate,
        localAmount,
        sort: 0,
      };
    }));
  }

  private async getUserDepartment(userId: string): Promise<string> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { departmentId: true },
    });
    if (!user || !user.departmentId) {
      throw new NotFoundException('用户未分配部门');
    }
    return user.departmentId;
  }
}
