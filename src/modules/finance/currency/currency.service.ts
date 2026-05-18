import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { CreateCurrencyDto } from './dto/create-currency.dto';
import { UpdateCurrencyDto } from './dto/update-currency.dto';
import { QueryCurrencyDto } from './dto/query-currency.dto';

@Injectable()
export class CurrencyService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateCurrencyDto) {
    return this.prisma.currency.create({ data: dto });
  }

  async findAll(query: QueryCurrencyDto) {
    const { keyword, isActive, page = 1, pageSize = 20 } = query;
    const where: any = {};

    if (isActive !== undefined) where.isActive = isActive;
    if (keyword) {
      where.OR = [
        { code: { contains: keyword } },
        { name: { contains: keyword } },
      ];
    }

    const [list, total] = await Promise.all([
      this.prisma.currency.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { sort: 'asc' },
      }),
      this.prisma.currency.count({ where }),
    ]);

    return { list, total, page, pageSize };
  }

  async findOne(id: string) {
    const currency = await this.prisma.currency.findUnique({ where: { id } });
    if (!currency) throw new NotFoundException('币种不存在');
    return currency;
  }

  async findByCode(code: string) {
    const currency = await this.prisma.currency.findUnique({ where: { code } });
    if (!currency) throw new NotFoundException('币种不存在');
    return currency;
  }

  async update(id: string, dto: UpdateCurrencyDto) {
    await this.findOne(id);
    return this.prisma.currency.update({ where: { id }, data: dto });
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.currency.delete({ where: { id } });
  }
}
