import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class BankAccountService {
  constructor(private prisma: PrismaService) {}

  async findAll() {
    return this.prisma.bankAccount.findMany({
      where: { deletedAt: null },
      orderBy: { accountName: 'asc' },
    });
  }

  async findOne(id: string) {
    const account = await this.prisma.bankAccount.findUnique({ where: { id } });
    if (!account || account.deletedAt) throw new NotFoundException('银行账户不存在');
    return account;
  }

  /** 获取账户余额 */
  async getBalance(id: string) {
    const account = await this.findOne(id);
    return { accountId: id, accountName: account.accountName, balance: Number(account.balance) };
  }

  /** 获取所有账户余额 */
  async getAllBalances() {
    const accounts = await this.prisma.bankAccount.findMany({
      where: { isActive: true, deletedAt: null },
    });
    return accounts.map((a) => ({
      id: a.id,
      accountName: a.accountName,
      accountNo: a.accountNo,
      bankName: a.bankName,
      currencyCode: a.currencyCode,
      balance: Number(a.balance),
    }));
  }

  /** 重建账户余额（从流水重新计算） */
  async reconcileBalance(id: string) {
    const account = await this.findOne(id);

    const result = await this.prisma.cashFlowRecord.aggregate({
      where: { bankAccountId: id },
      _sum: { amount: true },
    });

    // 收入为正，支出为负
    return Number(result._sum.amount || 0);
  }
}
