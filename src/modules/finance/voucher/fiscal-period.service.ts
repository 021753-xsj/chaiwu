import { Injectable, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { CreateFiscalPeriodDto, ClosePeriodDto } from './dto/create-fiscal-period.dto';

@Injectable()
export class FiscalPeriodService {
  constructor(private prisma: PrismaService) {}

  /** 批量创建财务期间 */
  async createYear(dto: CreateFiscalPeriodDto) {
    // 检查是否已存在
    const existing = await this.prisma.fiscalPeriod.findFirst({
      where: { fiscalYear: dto.fiscalYear },
    });
    if (existing) {
      throw new BadRequestException(`${dto.fiscalYear}年度的财务期间已存在`);
    }

    return this.prisma.$transaction(async (tx) => {
      const periods = await Promise.all(
        dto.periods.map((p) =>
          tx.fiscalPeriod.create({
            data: {
              fiscalYear: dto.fiscalYear,
              periodNumber: p.periodNumber,
              startDate: new Date(p.startDate),
              endDate: new Date(p.endDate),
            },
          }),
        ),
      );
      return periods;
    });
  }

  async findAll(fiscalYear?: number) {
    const where: any = {};
    if (fiscalYear) where.fiscalYear = fiscalYear;

    return this.prisma.fiscalPeriod.findMany({
      where,
      orderBy: [{ fiscalYear: 'desc' }, { periodNumber: 'asc' }],
    });
  }

  /** 获取当前开放的期间 */
  async getCurrentPeriod() {
    const now = new Date();
    return this.prisma.fiscalPeriod.findFirst({
      where: {
        startDate: { lte: now },
        endDate: { gte: now },
        status: 'OPEN',
      },
    });
  }

  /** 关账 */
  async closePeriod(dto: ClosePeriodDto, userId: string) {
    const period = await this.prisma.fiscalPeriod.findUnique({
      where: { fiscalYear_periodNumber: { fiscalYear: dto.fiscalYear, periodNumber: dto.periodNumber } },
    });
    if (!period) throw new BadRequestException('财务期间不存在');
    if (period.status === 'CLOSED') throw new BadRequestException('期间已关闭');

    // 检查期间内是否有未过账凭证
    const unpostedVouchers = await this.prisma.voucher.count({
      where: {
        fiscalYear: dto.fiscalYear,
        periodNumber: dto.periodNumber,
        status: 'DRAFT',
        deletedAt: null,
      },
    });
    if (unpostedVouchers > 0) {
      throw new BadRequestException(`期间内有 ${unpostedVouchers} 张未过账凭证，请先过账`);
    }

    return this.prisma.fiscalPeriod.update({
      where: { id: period.id },
      data: { status: 'CLOSED', closedAt: new Date(), closedBy: userId },
    });
  }

  /** 反关账 */
  async reopenPeriod(fiscalYear: number, periodNumber: number) {
    const period = await this.prisma.fiscalPeriod.findUnique({
      where: { fiscalYear_periodNumber: { fiscalYear, periodNumber } },
    });
    if (!period) throw new BadRequestException('财务期间不存在');
    if (period.status !== 'CLOSED') throw new BadRequestException('期间未关闭');

    return this.prisma.fiscalPeriod.update({
      where: { id: period.id },
      data: { status: 'OPEN', closedAt: null, closedBy: null },
    });
  }

  /** 验证期间是否可记账 */
  async validatePeriod(fiscalYear: number, periodNumber: number) {
    const period = await this.prisma.fiscalPeriod.findUnique({
      where: { fiscalYear_periodNumber: { fiscalYear, periodNumber } },
    });
    if (!period) throw new BadRequestException('财务期间不存在');
    if (period.status !== 'OPEN') throw new BadRequestException('财务期间未开启，不能记账');
    return period;
  }
}
