import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { FinanceException } from './constants/error-codes.constant';

@Injectable()
export class FinanceCoreService {
  constructor(protected prisma: PrismaService) {}

  /** 生成单号: 前缀 + yyyyMMdd + 6位序号 */
  async generateBusinessNo(prefix: string): Promise<string> {
    const date = new Date();
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    const dateStr = `${y}${m}${d}`;

    // 使用数据库序列保证唯一（避免并发重复）
    const seq = await this.prisma.$queryRaw<
      { nextval: bigint }[]
    >`SELECT nextval('seq_business_no')`;

    const seqStr = String(Number(seq[0].nextval) % 1000000).padStart(6, '0');
    return `${prefix}${dateStr}${seqStr}`;
  }

  /** 检查乐观锁冲突，抛出标准错误 */
  checkVersion(expected: number, actual: number): void {
    if (expected !== actual) {
      throw new FinanceException('F1010', '数据已被其他操作修改，请刷新后重试');
    }
  }
}
