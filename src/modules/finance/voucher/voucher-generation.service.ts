import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { VoucherService } from './voucher.service';

/**
 * 凭证自动生成引擎
 * 根据配置的规则，自动将业务单据转换为会计凭证
 */
@Injectable()
export class VoucherGenerationService {
  private readonly logger = new Logger(VoucherGenerationService.name);

  constructor(
    private prisma: PrismaService,
    private voucherService: VoucherService,
  ) {}

  /** 从报销单生成凭证 */
  async generateFromReimbursement(reimbursementId: string) {
    const reimbursement = await this.prisma.reimbursement.findUnique({
      where: { id: reimbursementId },
      include: { items: true },
    });
    if (!reimbursement) throw new Error('报销单不存在');

    const rule = await this.prisma.voucherGenerationRule.findFirst({
      where: { sourceType: 'REIMBURSEMENT', isActive: true },
    });
    if (!rule) {
      this.logger.warn('未找到报销凭证生成规则');
      return null;
    }

    const mappingRules = rule.mappingRules as Array<{
      expenseType: string;
      debitSubject: string;
      creditSubject: string;
    }>;

    const entries: Array<{
      accountSubjectId: string;
      direction: string;
      amount: number;
      summary?: string;
      departmentId?: string;
      sort: number;
    }> = [];

    for (const item of reimbursement.items) {
      const mapping = mappingRules.find((m) => m.expenseType === item.expenseType);
      const debitSubject = mapping?.debitSubject;
      const creditSubject = mapping?.creditSubject;

      if (!debitSubject || !creditSubject) continue;

      const debitSubj = await this.findSubjectByCode(debitSubject);
      const creditSubj = await this.findSubjectByCode(creditSubject);
      if (!debitSubj || !creditSubj) continue;

      const amount = Number(item.localAmount);

      // 费用科目 (借方)
      entries.push({
        accountSubjectId: debitSubj.id,
        direction: 'DEBIT',
        amount,
        summary: `报销: ${item.description || reimbursement.title}`,
        sort: entries.length,
      });

      // 应付科目 (贷方)
      entries.push({
        accountSubjectId: creditSubj.id,
        direction: 'CREDIT',
        amount,
        summary: `报销: ${item.description || reimbursement.title}`,
        sort: entries.length,
      });
    }

    if (entries.length === 0) return null;

    const date = reimbursement.createdAt;

    return this.voucherService.create({
      voucherDate: date.toISOString().split('T')[0],
      fiscalYear: date.getFullYear(),
      periodNumber: date.getMonth() + 1,
      voucherType: 'GENERAL',
      sourceType: 'REIMBURSEMENT',
      sourceId: reimbursement.id,
      sourceNo: reimbursement.requestNo,
      summary: `报销: ${reimbursement.title}`,
      entries,
    }, 'SYSTEM');
  }

  /** 从付款单生成凭证 */
  async generateFromPayment(paymentId: string) {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment) throw new Error('付款单不存在');

    const rule = await this.prisma.voucherGenerationRule.findFirst({
      where: { sourceType: 'PAYMENT', isActive: true },
    });
    if (!rule) {
      this.logger.warn('未找到付款凭证生成规则');
      return null;
    }

    const mappingRules = rule.mappingRules as Array<{
      debitSubject: string;
      creditSubject: string;
    }>;
    const defaultMapping = mappingRules[0];
    if (!defaultMapping) return null;

    const debitSubj = await this.findSubjectByCode(defaultMapping.debitSubject);
    const creditSubj = await this.findSubjectByCode(defaultMapping.creditSubject);
    if (!debitSubj || !creditSubj) return null;

    const date = payment.paidAt || payment.createdAt;

    return this.voucherService.create({
      voucherDate: date.toISOString().split('T')[0],
      fiscalYear: date.getFullYear(),
      periodNumber: date.getMonth() + 1,
      voucherType: 'PAYMENT',
      sourceType: 'PAYMENT',
      sourceId: payment.id,
      sourceNo: payment.paymentNo,
      summary: `付款: ${payment.payeeName} - ${payment.purpose || ''}`,
      entries: [
        { accountSubjectId: debitSubj.id, direction: 'DEBIT', amount: Number(payment.amount), sort: 0 },
        { accountSubjectId: creditSubj.id, direction: 'CREDIT', amount: Number(payment.amount), sort: 1 },
      ],
    }, 'SYSTEM');
  }

  private async findSubjectByCode(code: string) {
    return this.prisma.accountSubject.findFirst({ where: { code, deletedAt: null } });
  }
}
