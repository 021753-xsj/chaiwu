import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { QueryCashFlowDto } from './dto/query-cash-flow.dto';

@Injectable()
export class CashFlowService {
  constructor(private prisma: PrismaService) {}

  async findAll(query: QueryCashFlowDto) {
    const { bankAccountId, transactionType, startDate, endDate, page = 1, pageSize = 20 } = query;
    const where: any = {};

    if (bankAccountId) where.bankAccountId = bankAccountId;
    if (transactionType) where.transactionType = transactionType;
    if (startDate || endDate) {
      where.transactionDate = {};
      if (startDate) where.transactionDate.gte = new Date(startDate);
      if (endDate) where.transactionDate.lte = new Date(endDate);
    }

    const [list, total] = await Promise.all([
      this.prisma.cashFlowRecord.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          bankAccount: { select: { id: true, accountName: true, accountNo: true } },
        },
        orderBy: { transactionDate: 'desc' },
      }),
      this.prisma.cashFlowRecord.count({ where }),
    ]);

    return { list, total, page, pageSize };
  }

  /** 获取指定账户的流水汇总 */
  async getSummary(bankAccountId: string, startDate?: string, endDate?: string) {
    const where: any = { bankAccountId };
    if (startDate || endDate) {
      where.transactionDate = {};
      if (startDate) where.transactionDate.gte = new Date(startDate);
      if (endDate) where.transactionDate.lte = new Date(endDate);
    }

    const records = await this.prisma.cashFlowRecord.findMany({ where });

    const totalIncome = records
      .filter((r) => r.transactionType === 'INCOME')
      .reduce((sum, r) => sum + Number(r.amount), 0);

    const totalExpense = records
      .filter((r) => r.transactionType === 'EXPENSE')
      .reduce((sum, r) => sum + Number(r.amount), 0);

    return {
      totalIncome,
      totalExpense,
      netFlow: totalIncome - totalExpense,
      transactionCount: records.length,
    };
  }
}
