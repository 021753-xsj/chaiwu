import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { ImportStatementDto } from './dto/import-statement.dto';

@Injectable()
export class BankStatementService {
  constructor(private prisma: PrismaService) {}

  /** 导入银行流水 */
  async import(dto: ImportStatementDto, userId: string) {
    const account = await this.prisma.bankAccount.findUnique({
      where: { id: dto.bankAccountId },
    });
    if (!account) throw new NotFoundException('银行账户不存在');

    const importBatchNo = `IMP${Date.now()}`;

    return this.prisma.$transaction(async (tx) => {
      const batch = await tx.bankStatementImport.create({
        data: {
          bankAccountId: dto.bankAccountId,
          fileName: dto.fileName || '手动导入',
          importBatchNo,
          totalCount: dto.rows.length,
          status: 'COMPLETED',
          importedBy: userId,
        },
      });

      await tx.bankStatement.createMany({
        data: dto.rows.map((row) => ({
          importBatchId: batch.id,
          bankAccountId: dto.bankAccountId,
          transactionDate: new Date(row.transactionDate),
          valueDate: row.valueDate ? new Date(row.valueDate) : null,
          amount: row.amount,
          balance: row.balance,
          description: row.description,
          counterpartyName: row.counterpartyName,
          counterpartyAccount: row.counterpartyAccount,
          referenceNo: row.referenceNo,
        })),
      });

      return batch;
    });
  }

  /** 查询未匹配的银行流水 */
  async findUnmatched(bankAccountId?: string, page = 1, pageSize = 20) {
    const where: any = { matchedStatus: 'UNMATCHED' };
    if (bankAccountId) where.bankAccountId = bankAccountId;

    const [list, total] = await Promise.all([
      this.prisma.bankStatement.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { importBatch: { select: { importBatchNo: true } } },
        orderBy: { transactionDate: 'desc' },
      }),
      this.prisma.bankStatement.count({ where }),
    ]);

    return { list, total, page, pageSize };
  }

  /** 导入历史 */
  async findImports(bankAccountId?: string, page = 1, pageSize = 10) {
    const where: any = {};
    if (bankAccountId) where.bankAccountId = bankAccountId;

    const [list, total] = await Promise.all([
      this.prisma.bankStatementImport.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { importedAt: 'desc' },
      }),
      this.prisma.bankStatementImport.count({ where }),
    ]);

    return { list, total, page, pageSize };
  }
}
