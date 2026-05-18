import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { FinanceCoreService } from '../finance-core/finance-core.service';
import { CreateBudgetDto } from './dto/create-budget.dto';
import { UpdateBudgetDto } from './dto/update-budget.dto';
import { QueryBudgetDto } from './dto/query-budget.dto';
import { BudgetStatus } from '@prisma/client';

@Injectable()
export class BudgetService {
  constructor(
    private prisma: PrismaService,
    private financeCore: FinanceCoreService,
  ) {}

  async create(dto: CreateBudgetDto, userId: string) {
    const totalAmount = dto.items.reduce((sum, item) => sum + item.budgetAmount, 0);
    const budgetNo = await this.financeCore.generateBusinessNo('B');

    return this.prisma.$transaction(async (tx) => {
      const budget = await tx.budget.create({
        data: {
          fiscalYear: dto.fiscalYear,
          budgetNo,
          name: dto.name,
          departmentId: dto.departmentId,
          projectId: dto.projectId,
          costCenterId: dto.costCenterId,
          totalAmount,
          currencyCode: dto.currencyCode || 'CNY',
          status: BudgetStatus.DRAFT,
          createdBy: userId,
          items: {
            create: dto.items.map((item) => ({
              expenseType: item.expenseType,
              budgetAmount: item.budgetAmount,
              usedAmount: 0,
              frozenAmount: 0,
              availableAmount: item.budgetAmount,
            })),
          },
        },
        include: { items: true },
      });

      return budget;
    });
  }

  async findAll(query: QueryBudgetDto) {
    const { fiscalYear, departmentId, status, page = 1, pageSize = 10 } = query;
    const where: any = { deletedAt: null };

    if (fiscalYear) where.fiscalYear = fiscalYear;
    if (departmentId) where.departmentId = departmentId;
    if (status) where.status = status;

    const [list, total] = await Promise.all([
      this.prisma.budget.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          items: true,
          _count: { select: { consumptions: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.budget.count({ where }),
    ]);

    return { list, total, page, pageSize };
  }

  async findOne(id: string) {
    const budget = await this.prisma.budget.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!budget || budget.deletedAt) throw new NotFoundException('预算不存在');
    return budget;
  }

  async update(id: string, dto: UpdateBudgetDto) {
    const existing = await this.findOne(id);
    if (existing.status !== BudgetStatus.DRAFT) {
      throw new BadRequestException('只有草稿状态的预算可以编辑');
    }

    return this.prisma.$transaction(async (tx) => {
      if (dto.items) {
        await tx.budgetItem.deleteMany({ where: { budgetId: id } });
      }

      const totalAmount = dto.items
        ? dto.items.reduce((sum, item) => sum + item.budgetAmount, 0)
        : Number(existing.totalAmount);

      return tx.budget.update({
        where: { id },
        data: {
          name: dto.name,
          departmentId: dto.departmentId,
          projectId: dto.projectId,
          costCenterId: dto.costCenterId,
          totalAmount,
          remark: dto.remark,
          items: dto.items
            ? { create: dto.items.map((item) => ({
                expenseType: item.expenseType,
                budgetAmount: item.budgetAmount,
                usedAmount: 0,
                frozenAmount: 0,
                availableAmount: item.budgetAmount,
              })) }
            : undefined,
        },
        include: { items: true },
      });
    });
  }

  async submit(id: string) {
    const budget = await this.findOne(id);
    if (budget.status !== BudgetStatus.DRAFT) {
      throw new BadRequestException('只有草稿状态的预算可以提交');
    }

    return this.prisma.budget.update({
      where: { id },
      data: { status: BudgetStatus.SUBMITTED },
    });
  }

  async approve(id: string) {
    const budget = await this.findOne(id);
    if (budget.status !== BudgetStatus.SUBMITTED) {
      throw new BadRequestException('只有已提交的预算可以通过');
    }

    return this.prisma.budget.update({
      where: { id },
      data: { status: BudgetStatus.APPROVED },
    });
  }

  async close(id: string) {
    const budget = await this.findOne(id);
    if (budget.status === BudgetStatus.CLOSED) {
      throw new BadRequestException('预算已关闭');
    }

    return this.prisma.budget.update({
      where: { id },
      data: { status: BudgetStatus.CLOSED },
    });
  }

  async remove(id: string) {
    const budget = await this.findOne(id);
    if (budget.status !== BudgetStatus.DRAFT) {
      throw new BadRequestException('只有草稿状态的预算可以删除');
    }
    await this.prisma.budget.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  /** 按条件查找可用的预算项 */
  async findBudgetItem(params: {
    departmentId: string;
    expenseType: string;
    projectId?: string;
    date?: Date;
  }) {
    const year = (params.date || new Date()).getFullYear();
    const where: any = {
      budget: {
        fiscalYear: year,
        departmentId: params.departmentId,
        status: BudgetStatus.APPROVED,
        deletedAt: null,
      },
      expenseType: params.expenseType,
    };

    if (params.projectId) {
      where.budget.projectId = params.projectId;
    }

    const items = await this.prisma.budgetItem.findMany({
      where,
      include: { budget: { select: { id: true, name: true, currencyCode: true } } },
      orderBy: { createdAt: 'desc' },
    });

    return items;
  }

  /** 获取预算使用报告 */
  async getBudgetReport(departmentId?: string, fiscalYear?: number) {
    const year = fiscalYear || new Date().getFullYear();
    const where: any = {
      budget: { fiscalYear: year, deletedAt: null, status: BudgetStatus.APPROVED },
    };
    if (departmentId) where.budget.departmentId = departmentId;

    const items = await this.prisma.budgetItem.findMany({
      where,
      include: { budget: { select: { name: true, departmentId: true, currencyCode: true } } },
    });

    const summary = items.map((item) => ({
      budgetId: item.budgetId,
      expenseType: item.expenseType,
      budgetAmount: Number(item.budgetAmount),
      usedAmount: Number(item.usedAmount),
      frozenAmount: Number(item.frozenAmount),
      availableAmount: Number(item.availableAmount),
      usageRate: Number(item.budgetAmount) > 0
        ? Math.round((Number(item.usedAmount) / Number(item.budgetAmount)) * 100 * 100) / 100
        : 0,
    }));

    const totals = summary.reduce(
      (acc, cur) => ({
        budgetAmount: acc.budgetAmount + cur.budgetAmount,
        usedAmount: acc.usedAmount + cur.usedAmount,
        frozenAmount: acc.frozenAmount + cur.frozenAmount,
        availableAmount: acc.availableAmount + cur.availableAmount,
      }),
      { budgetAmount: 0, usedAmount: 0, frozenAmount: 0, availableAmount: 0 },
    );

    return { summary, totals };
  }
}
