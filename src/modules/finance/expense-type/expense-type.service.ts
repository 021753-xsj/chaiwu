import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { CreateExpenseTypeDto } from './dto/create-expense-type.dto';

@Injectable()
export class ExpenseTypeService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateExpenseTypeDto) {
    return this.prisma.expenseType.create({ data: dto });
  }

  async findAll() {
    return this.prisma.expenseType.findMany({
      where: { status: 1 },
      orderBy: { sort: 'asc' },
    });
  }

  async findTree() {
    const all = await this.prisma.expenseType.findMany({
      where: { status: 1 },
      orderBy: { sort: 'asc' },
    });
    return this.buildTree(all);
  }

  async findOne(id: string) {
    const type = await this.prisma.expenseType.findUnique({ where: { id } });
    if (!type) throw new NotFoundException('费用类型不存在');
    return type;
  }

  async update(id: string, dto: Partial<CreateExpenseTypeDto>) {
    await this.findOne(id);
    return this.prisma.expenseType.update({ where: { id }, data: dto });
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.expenseType.delete({ where: { id } });
  }

  private buildTree(items: any[]): any[] {
    const map = new Map<string, any>();
    const roots: any[] = [];
    items.forEach((item) => map.set(item.id, { ...item, children: [] }));
    items.forEach((item) => {
      const node = map.get(item.id);
      if (item.parentId && map.has(item.parentId)) {
        map.get(item.parentId).children.push(node);
      } else {
        roots.push(node);
      }
    });
    return roots;
  }
}
