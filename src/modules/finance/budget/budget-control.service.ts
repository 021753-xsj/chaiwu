import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { FINANCE_ERROR, throwFinanceError } from '../finance-core/constants/error-codes.constant';
import { BudgetAction, BudgetSourceType } from '@prisma/client';

/**
 * 预算控制引擎
 * 职责：预算检查、冻结、消耗、解冻、退回
 */
@Injectable()
export class BudgetControlService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) {}

  /** 检查预算是否充足 */
  async checkAvailable(budgetItemId: string, amount: number): Promise<boolean> {
    const item = await this.prisma.budgetItem.findUnique({ where: { id: budgetItemId } });
    if (!item) return false;
    return Number(item.availableAmount) >= amount;
  }

  /** 批量检查预算 */
  async checkBatch(items: Array<{ budgetItemId: string; amount: number }>) {
    const results = await Promise.all(
      items.map(async ({ budgetItemId, amount }) => ({
        budgetItemId,
        available: await this.checkAvailable(budgetItemId, amount),
        amount,
      })),
    );
    return results;
  }

  /** 冻结预算（审批通过时） */
  async freeze(
    params: {
      budgetItemId: string;
      amount: number;
      sourceType: BudgetSourceType;
      sourceId: string;
      sourceNo: string;
      description?: string;
    },
    tx?: any,
  ) {
    const executor = tx || this.prisma;
    return this.executeBudgetAction(
      {
        ...params,
        action: BudgetAction.FREEZE,
        amountField: 'frozenAmount',
        sign: 1,
      },
      executor,
    );
  }

  /** 消耗预算（付款完成时）：增加已用量，同时释放冻结量 */
  async consume(params: {
    budgetItemId: string;
    amount: number;
    sourceType: BudgetSourceType;
    sourceId: string;
    sourceNo: string;
    description?: string;
  }) {
    const { budgetItemId, amount, sourceType, sourceId, sourceNo, description } = params;

    return this.prisma.$transaction(async (tx) => {
      const item = await tx.budgetItem.findUnique({
        where: { id: budgetItemId },
        include: { budget: { select: { id: true, currencyCode: true } } },
      });

      if (!item) {
        throw new BadRequestException('预算明细不存在');
      }

      const currentUsed = Number(item.usedAmount);
      const currentFrozen = Number(item.frozenAmount);
      const currentAvailable = Number(item.availableAmount);

      if (currentFrozen < amount) {
        throw new BadRequestException('冻结余额不足，无法消耗');
      }

      const newUsedAmount = currentUsed + amount;
      const newFrozenAmount = currentFrozen - amount;
      const newAvailable = Number(item.budgetAmount) - newUsedAmount - newFrozenAmount;

      const updated = await tx.budgetItem.updateMany({
        where: { id: budgetItemId, version: item.version },
        data: {
          usedAmount: newUsedAmount,
          frozenAmount: newFrozenAmount,
          availableAmount: newAvailable,
          version: { increment: 1 },
        },
      });

      if (updated.count === 0) {
        throwFinanceError(FINANCE_ERROR.OPTIMISTIC_LOCK_CONFLICT);
      }

      await tx.budgetConsumption.create({
        data: {
          budgetId: item.budget.id,
          budgetItemId,
          sourceType,
          sourceId,
          sourceNo,
          action: BudgetAction.CONSUME,
          amount,
          balanceBefore: currentAvailable,
          balanceAfter: newAvailable,
          currencyCode: item.budget.currencyCode,
          description: description || 'CONSUME 预算操作',
          createdBy: 'SYSTEM',
        },
      });

      await this.audit.log({
        action: 'CONSUME',
        entityType: 'BUDGET',
        entityId: item.budget.id,
        snapshotBefore: { usedAmount: currentUsed, frozenAmount: currentFrozen, availableAmount: currentAvailable },
        snapshotAfter: { usedAmount: newUsedAmount, frozenAmount: newFrozenAmount, availableAmount: newAvailable },
      }, tx);

      return { budgetItemId, action: BudgetAction.CONSUME, newAvailable };
    });
  }

  /** 解冻预算（驳回/撤销时） */
  async unfreeze(
    params: {
      budgetItemId: string;
      amount: number;
      sourceType: BudgetSourceType;
      sourceId: string;
      sourceNo: string;
      description?: string;
    },
    tx?: any,
  ) {
    const executor = tx || this.prisma;
    return this.executeBudgetAction(
      { ...params, action: BudgetAction.UNFREEZE, amountField: 'frozenAmount', sign: -1 },
      executor,
    );
  }

  /** 退回预算（红冲/退款时） */
  async return_(
    params: {
      budgetItemId: string;
      amount: number;
      sourceType: BudgetSourceType;
      sourceId: string;
      sourceNo: string;
      description?: string;
    },
    tx?: any,
  ) {
    const executor = tx || this.prisma;
    return this.executeBudgetAction(
      { ...params, action: BudgetAction.RETURN, amountField: 'usedAmount', sign: -1 },
      executor,
    );
  }

  private async executeBudgetAction(
    params: {
      budgetItemId: string;
      amount: number;
      sourceType: BudgetSourceType;
      sourceId: string;
      sourceNo: string;
      action: BudgetAction;
      amountField: 'frozenAmount' | 'usedAmount';
      sign: 1 | -1;
      description?: string;
    },
    prisma: any = this.prisma,
  ) {
    const { budgetItemId, amount, sourceType, sourceId, sourceNo, action, amountField, sign, description } = params;

    const item = await prisma.budgetItem.findUnique({
      where: { id: budgetItemId },
      include: { budget: { select: { id: true, currencyCode: true } } },
    });

    if (!item) {
      throw new BadRequestException('预算明细不存在');
    }

    const currentAmount = Number(item[amountField]);
    const currentAvailable = Number(item.availableAmount);

    // 计算新值
    const newFieldAmount = currentAmount + sign * amount;
    let newAvailable: number;

    switch (action) {
      case BudgetAction.FREEZE:
        newAvailable = currentAvailable - amount;
        break;
      case BudgetAction.UNFREEZE:
        newAvailable = currentAvailable + amount;
        break;
      case BudgetAction.RETURN:
        newAvailable = Number(item.budgetAmount) - (Number(item.usedAmount) - amount) - Number(item.frozenAmount);
        break;
      default:
        newAvailable = currentAvailable;
    }

    // 预算不足检查
    if (action === BudgetAction.FREEZE && newAvailable < 0) {
      throwFinanceError(FINANCE_ERROR.BUDGET_INSUFFICIENT);
    }

    // 乐观锁更新
    const updated = await prisma.budgetItem.updateMany({
      where: { id: budgetItemId, version: item.version },
      data: {
        [amountField]: newFieldAmount,
        availableAmount: newAvailable,
        version: { increment: 1 },
      },
    });

    if (updated.count === 0) {
      throwFinanceError(FINANCE_ERROR.OPTIMISTIC_LOCK_CONFLICT);
    }

    // 记录消耗日志
    await prisma.budgetConsumption.create({
      data: {
        budgetId: item.budget.id,
        budgetItemId,
        sourceType,
        sourceId,
        sourceNo,
        action,
        amount,
        balanceBefore: currentAvailable,
        balanceAfter: newAvailable,
        currencyCode: item.budget.currencyCode,
        description: description || `${action} 预算操作`,
        createdBy: 'SYSTEM',
      },
    });

    await this.audit.log({
      action: action as string,
      entityType: 'BUDGET',
      entityId: item.budget.id,
      snapshotBefore: { [amountField]: currentAmount, availableAmount: currentAvailable },
      snapshotAfter: { [amountField]: newFieldAmount, availableAmount: newAvailable },
    }, prisma);

    return { budgetItemId, action, newAvailable };
  }
}
