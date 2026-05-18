import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { CreateCostCenterDto } from './dto/create-cost-center.dto';
import { UpdateCostCenterDto } from './dto/update-cost-center.dto';

@Injectable()
export class CostCenterService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateCostCenterDto) {
    return this.prisma.costCenter.create({
      data: dto,
      include: { parent: true, children: true },
    });
  }

  /** 返回树形结构 */
  async findTree() {
    const all = await this.prisma.costCenter.findMany({
      where: { deletedAt: null },
      orderBy: { code: 'asc' },
    });
    return this.buildTree(all);
  }

  async findAll() {
    return this.prisma.costCenter.findMany({
      where: { deletedAt: null },
      include: { parent: { select: { id: true, name: true, code: true } } },
      orderBy: { code: 'asc' },
    });
  }

  async findOne(id: string) {
    const center = await this.prisma.costCenter.findUnique({
      where: { id },
      include: { parent: true, children: true },
    });
    if (!center || center.deletedAt) throw new NotFoundException('成本中心不存在');
    return center;
  }

  async update(id: string, dto: UpdateCostCenterDto) {
    await this.findOne(id);
    return this.prisma.costCenter.update({
      where: { id },
      data: dto,
      include: { parent: true, children: true },
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    // 检查是否有子节点
    const children = await this.prisma.costCenter.count({ where: { parentId: id, deletedAt: null } });
    if (children > 0) {
      throw new NotFoundException('存在子级成本中心，无法删除');
    }
    await this.prisma.costCenter.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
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
