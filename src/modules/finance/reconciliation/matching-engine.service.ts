import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';

/**
 * 对账匹配引擎
 * 支持自动匹配和手动匹配
 */
@Injectable()
export class MatchingEngineService {
  constructor(private prisma: PrismaService) {}

  /** 自动匹配（分批处理，单事务提交） */
  async autoMatch(bankAccountId?: string, batchSize = 100) {
    const matchWhere: any = { matchedStatus: 'UNMATCHED' };
    if (bankAccountId) matchWhere.bankAccountId = bankAccountId;

    // 预加载已付付款单和未匹配资金流水（全量数据在内存中匹配效率更高）
    const [payments, cashFlowRecords] = await Promise.all([
      this.prisma.payment.findMany({
        where: {
          status: 'PAID',
          ...(bankAccountId ? { bankAccountId } : {}),
        },
      }),
      this.prisma.cashFlowRecord.findMany({
        where: matchWhere,
      }),
    ]);

    let matchCount = 0;
    let processedCount = 0;
    let totalStatements = 0;

    // 分批处理银行流水，避免大事务
    const processBatch = async (skip: number) => {
      const statements = await this.prisma.bankStatement.findMany({
        where: matchWhere,
        orderBy: { transactionDate: 'desc' },
        take: batchSize,
        skip,
      });

      if (statements.length === 0) return statements;

      return this.prisma.$transaction(async (tx) => {
        for (const stmt of statements) {
          const absAmount = Math.abs(Number(stmt.amount));

          // 策略1：精确匹配（金额 + 参考号）
          const exactMatch = cashFlowRecords.find(
            (cf) => Number(cf.amount) === absAmount && cf.bankNo === stmt.referenceNo,
          );

          if (exactMatch) {
            await this.createMatchInternal(tx, 'AUTO', 'CASH_FLOW', exactMatch.id, stmt.id, 0);
            matchCount++;
            continue;
          }

          // 策略2：金额匹配（无参考号，±3天窗口）
          const dateFrom = new Date(stmt.transactionDate.getTime() - 3 * 86400000);
          const dateTo = new Date(stmt.transactionDate.getTime() + 3 * 86400000);

          const amountMatch = cashFlowRecords.find(
            (cf) =>
              Number(cf.amount) === absAmount &&
              cf.transactionDate >= dateFrom &&
              cf.transactionDate <= dateTo,
          );

          if (amountMatch) {
            await this.createMatchInternal(tx, 'AUTO', 'CASH_FLOW', amountMatch.id, stmt.id, 0);
            matchCount++;
            continue;
          }

          // 策略3：付款单匹配（付款人名称包含在流水描述中）
          const paymentMatch = payments.find(
            (p) =>
              Number(p.amount) === absAmount &&
              stmt.description?.includes(p.payeeName),
          );

          if (paymentMatch) {
            await this.createMatchInternal(tx, 'AUTO', 'PAYMENT', paymentMatch.id, stmt.id, 0);
            matchCount++;
          }
        }
        return statements;
      });
    };

    // 分批处理
    do {
      const batch = await processBatch(processedCount);
      if (batch.length === 0) break;
      processedCount += batch.length;
      totalStatements = processedCount;
    } while (processedCount % batchSize === 0);

    return { matchCount, totalUnmatched: totalStatements - matchCount };
  }

  /** 手动匹配 */
  async manualMatch(params: {
    sourceType: string;
    sourceId: string;
    bankStatementId: string;
    amountDifference?: number;
    matchedBy: string;
    remark?: string;
  }) {
    return this.prisma.$transaction(async (tx) => {
      return this.createMatchInternal(
        tx,
        'MANUAL',
        params.sourceType,
        params.sourceId,
        params.bankStatementId,
        params.amountDifference || 0,
        params.matchedBy,
        params.remark,
      );
    });
  }

  /** 获取对账报告 */
  async getReport(bankAccountId?: string) {
    const where: any = {};
    if (bankAccountId) where.bankAccountId = bankAccountId;

    const matches = await this.prisma.reconciliationMatch.findMany({
      where,
      include: { adjustments: true },
    });

    const summary = {
      totalMatches: matches.length,
      autoMatches: matches.filter((m) => m.matchType === 'AUTO').length,
      manualMatches: matches.filter((m) => m.matchType === 'MANUAL').length,
      fullMatches: matches.filter((m) => m.matchStatus === 'FULL_MATCH').length,
      partialMatches: matches.filter((m) => m.matchStatus === 'PARTIAL_MATCH').length,
      mismatches: matches.filter((m) => m.matchStatus === 'MISMATCH').length,
      unresolvedAdjustments: matches.filter(
        (m) => m.adjustments.some((a) => a.resolution === 'PENDING'),
      ).length,
    };

    return summary;
  }

  /** 创建匹配记录（需在事务内调用） */
  private async createMatchInternal(
    tx: any,
    matchType: string,
    sourceType: string,
    sourceId: string,
    bankStatementId: string,
    amountDifference: number,
    matchedBy?: string,
    remark?: string,
  ) {
    const match = await tx.reconciliationMatch.create({
      data: {
        ruleId: '',
        matchType,
        sourceType,
        sourceId,
        bankStatementId,
        matchStatus: amountDifference === 0 ? 'FULL_MATCH' : 'PARTIAL_MATCH',
        amountDifference,
        matchedBy: matchedBy || 'SYSTEM',
        remark,
      },
    });

    // 更新银行流水的匹配状态
    await tx.bankStatement.update({
      where: { id: bankStatementId },
      data: {
        matchedStatus: amountDifference === 0 ? 'MATCHED' : 'PARTIAL_MATCH',
        matchedAt: new Date(),
      },
    });

    // 更新资金/付款流水的匹配状态（仅当 sourceType=CASH_FLOW 时有效）
    if (sourceType === 'CASH_FLOW') {
      await tx.cashFlowRecord.update({
        where: { id: sourceId },
        data: {
          matchedStatus: amountDifference === 0 ? 'MATCHED' : 'PARTIAL_MATCH',
        },
      }).catch(() => {
        // 资金流水可能不存在，忽略
      });
    }

    return match;
  }
}
