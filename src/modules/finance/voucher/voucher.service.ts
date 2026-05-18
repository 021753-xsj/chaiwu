import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { FinanceCoreService } from '../finance-core/finance-core.service';
import { AuditService } from '../audit/audit.service';
import { FiscalPeriodService } from './fiscal-period.service';
import { CreateVoucherDto, VoucherEntryDto } from './dto/create-voucher.dto';
import { QueryVoucherDto } from './dto/query-voucher.dto';
import { VoucherStatus, VoucherType, Prisma } from '@prisma/client';

@Injectable()
export class VoucherService {
  constructor(
    private prisma: PrismaService,
    private financeCore: FinanceCoreService,
    private fiscalPeriod: FiscalPeriodService,
    private audit: AuditService,
  ) {}

  async create(dto: CreateVoucherDto, userId: string) {
    // 验证财务期间
    await this.fiscalPeriod.validatePeriod(dto.fiscalYear, dto.periodNumber);

    // 验证借贷平衡
    this.validateBalances(dto.entries);

    const voucherNo = await this.financeCore.generateBusinessNo('V');
    const totalDebit = dto.entries.filter((e) => e.direction === 'DEBIT').reduce((s, e) => s + e.amount, 0);
    const totalCredit = dto.entries.filter((e) => e.direction === 'CREDIT').reduce((s, e) => s + e.amount, 0);

    return this.prisma.$transaction(async (tx) => {
      const voucher = await tx.voucher.create({
        data: {
          voucherNo,
          voucherDate: new Date(dto.voucherDate),
          fiscalYear: dto.fiscalYear,
          periodNumber: dto.periodNumber,
          voucherType: (dto.voucherType as VoucherType) || VoucherType.GENERAL,
          sourceType: dto.sourceType,
          sourceId: dto.sourceId,
          sourceNo: dto.sourceNo,
          summary: dto.summary,
          totalDebit,
          totalCredit,
          attachmentCount: dto.attachmentCount || 0,
          status: VoucherStatus.DRAFT,
          createdBy: userId,
          entries: {
            create: dto.entries.map((e) => ({
              accountSubjectId: e.accountSubjectId,
              direction: e.direction as any,
              amount: e.amount,
              summary: e.summary,
              departmentId: e.departmentId,
              costCenterId: e.costCenterId,
              sort: e.sort || 0,
            })),
          },
        },
        include: { entries: { orderBy: { sort: 'asc' } } },
      });

      await this.audit.log({
        action: 'CREATE',
        entityType: 'VOUCHER',
        entityId: voucher.id,
        entityNo: voucherNo,
        snapshotAfter: { status: 'DRAFT', totalDebit, totalCredit },
      }, tx);

      return voucher;
    });
  }

  async findAll(query: QueryVoucherDto) {
    const { status, voucherType, fiscalYear, periodNumber, keyword, startDate, endDate, page = 1, pageSize = 10 } = query;
    const where: any = { deletedAt: null };

    if (status) where.status = status;
    if (voucherType) where.voucherType = voucherType;
    if (fiscalYear) where.fiscalYear = fiscalYear;
    if (periodNumber) where.periodNumber = periodNumber;
    if (startDate || endDate) {
      where.voucherDate = {};
      if (startDate) where.voucherDate.gte = new Date(startDate);
      if (endDate) where.voucherDate.lte = new Date(endDate);
    }
    if (keyword) {
      where.OR = [
        { voucherNo: { contains: keyword } },
        { summary: { contains: keyword } },
      ];
    }

    const [list, total] = await Promise.all([
      this.prisma.voucher.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { _count: { select: { entries: true } } },
        orderBy: { voucherDate: 'desc' },
      }),
      this.prisma.voucher.count({ where }),
    ]);

    return { list, total, page, pageSize };
  }

  async findOne(id: string) {
    const voucher = await this.prisma.voucher.findUnique({
      where: { id },
      include: {
        entries: {
          include: { accountSubject: { select: { code: true, name: true } } },
          orderBy: { sort: 'asc' },
        },
      },
    });
    if (!voucher || voucher.deletedAt) throw new NotFoundException('凭证不存在');
    return voucher;
  }

  /** 过账（审核） */
  async post(id: string, userId: string) {
    const voucher = await this.findOne(id);
    if (voucher.status !== VoucherStatus.DRAFT) {
      throw new BadRequestException('只有草稿状态的凭证可以过账');
    }

    // 验证期间
    await this.fiscalPeriod.validatePeriod(voucher.fiscalYear, voucher.periodNumber);

    return this.prisma.voucher.update({
      where: { id },
      data: {
        status: VoucherStatus.POSTED,
        postedBy: userId,
        postedAt: new Date(),
      },
    });
  }

  /** 冲销（红字冲销） */
  async reverse(id: string, userId: string) {
    const voucher = await this.findOne(id);
    if (voucher.status !== VoucherStatus.POSTED) {
      throw new BadRequestException('只有已过账的凭证可以冲销');
    }
    if (voucher.reversedVoucherId) {
      throw new BadRequestException('凭证已被冲销');
    }

    // 生成冲销凭证（借贷互换）
    const reverseNo = await this.financeCore.generateBusinessNo('VR');

    return this.prisma.$transaction(async (tx) => {
      // 在事务内重新读取凭证及分录
      const fullVoucher = await tx.voucher.findUnique({
        where: { id },
        include: { entries: true },
      });
      if (!fullVoucher) throw new NotFoundException('凭证不存在');

      const reversed = await tx.voucher.create({
        data: {
          voucherNo: reverseNo,
          voucherDate: new Date(),
          fiscalYear: fullVoucher.fiscalYear,
          periodNumber: fullVoucher.periodNumber,
          voucherType: fullVoucher.voucherType,
          sourceType: fullVoucher.sourceType,
          sourceId: fullVoucher.sourceId,
          sourceNo: fullVoucher.sourceNo,
          summary: `冲销: ${fullVoucher.voucherNo} - ${fullVoucher.summary}`,
          totalDebit: fullVoucher.totalCredit,
          totalCredit: fullVoucher.totalDebit,
          status: VoucherStatus.POSTED,
          postedBy: userId,
          postedAt: new Date(),
          createdBy: userId,
          entries: {
            create: fullVoucher.entries.map((e) => ({
              accountSubjectId: e.accountSubjectId,
              direction: e.direction === 'DEBIT' ? 'CREDIT' : 'DEBIT',
              amount: e.amount,
              summary: `冲销: ${e.summary || fullVoucher.summary}`,
              sort: e.sort,
            })),
          },
        },
      });

      // 标记原凭证被冲销
      await tx.voucher.update({
        where: { id },
        data: { status: VoucherStatus.REVERSED, reversedVoucherId: reversed.id },
      });

      return reversed;
    });
  }

  async remove(id: string) {
    const voucher = await this.findOne(id);
    if (voucher.status !== VoucherStatus.DRAFT) {
      throw new BadRequestException('只有草稿状态的凭证可以删除');
    }
    await this.prisma.voucher.update({ where: { id }, data: { deletedAt: new Date() } });
  }

  /** 借贷平衡校验 */
  private validateBalances(entries: VoucherEntryDto[]) {
    let debitTotal = 0;
    let creditTotal = 0;
    for (const e of entries) {
      if (e.direction === 'DEBIT') debitTotal += e.amount;
      else if (e.direction === 'CREDIT') creditTotal += e.amount;
    }
    if (Math.abs(debitTotal - creditTotal) > 0.01) {
      throw new BadRequestException(`借贷不平衡: 借方 ${debitTotal} ≠ 贷方 ${creditTotal}`);
    }
    if (entries.length < 2) {
      throw new BadRequestException('凭证至少需要两条分录');
    }
  }

  /** 科目余额表 */
  async getSubjectBalance(fiscalYear: number, periodNumber?: number, accountSubjectId?: string) {
    const where: any = {
      fiscalYear,
      status: 'POSTED',
      deletedAt: null,
    };
    if (periodNumber) where.periodNumber = { lte: periodNumber };

    const vouchers = await this.prisma.voucher.findMany({
      where,
      include: { entries: true },
    });

    const balances: Record<string, { debit: number; credit: number; subjectId: string }> = {};

    for (const v of vouchers) {
      for (const e of v.entries) {
        if (accountSubjectId && e.accountSubjectId !== accountSubjectId) continue;
        if (!balances[e.accountSubjectId]) {
          balances[e.accountSubjectId] = { debit: 0, credit: 0, subjectId: e.accountSubjectId };
        }
        if (e.direction === 'DEBIT') balances[e.accountSubjectId].debit += Number(e.amount);
        else balances[e.accountSubjectId].credit += Number(e.amount);
      }
    }

    // 加载科目名称
    const subjectIds = Object.keys(balances);
    const subjects = await this.prisma.accountSubject.findMany({
      where: { id: { in: subjectIds } },
      select: { id: true, code: true, name: true, type: true },
    });
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));

    return Object.values(balances).map((b) => {
      const subj = subjectMap.get(b.subjectId);
      const balance = subj?.type === 'asset' || subj?.type === 'expense'
        ? b.debit - b.credit
        : b.credit - b.debit;
      return {
        subjectCode: subj?.code,
        subjectName: subj?.name,
        subjectType: subj?.type,
        totalDebit: b.debit,
        totalCredit: b.credit,
        balance,
      };
    });
  }
}
