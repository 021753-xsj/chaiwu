import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { CreateExchangeRateDto } from './dto/create-exchange-rate.dto';
import { QueryExchangeRateDto } from './dto/query-exchange-rate.dto';

@Injectable()
export class ExchangeRateService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateExchangeRateDto) {
    return this.prisma.exchangeRate.create({
      data: {
        fromCurrency: dto.fromCurrency,
        toCurrency: dto.toCurrency,
        rate: dto.rate,
        effectiveDate: new Date(dto.effectiveDate),
        source: dto.source || 'MANUAL',
      },
    });
  }

  async findAll(query: QueryExchangeRateDto) {
    const { fromCurrency, toCurrency, effectiveDate, page = 1, pageSize = 20 } = query;
    const where: any = {};

    if (fromCurrency) where.fromCurrency = fromCurrency;
    if (toCurrency) where.toCurrency = toCurrency;
    if (effectiveDate) {
      const date = new Date(effectiveDate);
      where.effectiveDate = {
        gte: new Date(date.setHours(0, 0, 0, 0)),
        lte: new Date(date.setHours(23, 59, 59, 999)),
      };
    }

    const [list, total] = await Promise.all([
      this.prisma.exchangeRate.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { effectiveDate: 'desc' },
      }),
      this.prisma.exchangeRate.count({ where }),
    ]);

    return { list, total, page, pageSize };
  }

  /** 获取指定日期的最新汇率 */
  async getRate(fromCurrency: string, toCurrency: string, date: Date = new Date()) {
    const rate = await this.prisma.exchangeRate.findFirst({
      where: {
        fromCurrency,
        toCurrency,
        effectiveDate: { lte: date },
      },
      orderBy: { effectiveDate: 'desc' },
    });

    if (!rate) {
      throw new NotFoundException(`未找到 ${fromCurrency}→${toCurrency} 的汇率`);
    }
    return rate;
  }

  /** 批量转换金额 */
  async convertAmount(
    amount: number,
    fromCurrency: string,
    toCurrency: string,
    date?: Date,
  ) {
    if (fromCurrency === toCurrency) return amount;

    const rate = await this.getRate(fromCurrency, toCurrency, date);
    return Number(rate.rate) * amount;
  }

  async remove(id: string) {
    const rate = await this.prisma.exchangeRate.findUnique({ where: { id } });
    if (!rate) throw new NotFoundException('汇率记录不存在');
    await this.prisma.exchangeRate.delete({ where: { id } });
  }
}
