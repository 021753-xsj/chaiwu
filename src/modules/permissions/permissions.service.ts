import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreatePermissionDto } from './dto/create-permission.dto';
import { UpdatePermissionDto } from './dto/update-permission.dto';

@Injectable()
export class PermissionsService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreatePermissionDto) {
    return this.prisma.permission.create({ data: dto });
  }

  async findTree() {
    const permissions = await this.prisma.permission.findMany({
      where: { deletedAt: null },
      orderBy: [{ sort: 'asc' }, { createdAt: 'asc' }],
    });
    return this.buildTree(permissions);
  }

  async findOne(id: string) {
    const permission = await this.prisma.permission.findUnique({
      where: { id },
      include: {
        parent: { select: { id: true, name: true } },
        children: { where: { deletedAt: null } },
      },
    });

    if (!permission || permission.deletedAt) {
      throw new NotFoundException('权限不存在');
    }

    return permission;
  }

  async update(id: string, dto: UpdatePermissionDto) {
    const perm = await this.prisma.permission.findUnique({ where: { id } });
    if (!perm || perm.deletedAt) {
      throw new NotFoundException('权限不存在');
    }

    return this.prisma.permission.update({ where: { id }, data: dto });
  }

  async remove(id: string) {
    const perm = await this.prisma.permission.findUnique({ where: { id } });
    if (!perm || perm.deletedAt) {
      throw new NotFoundException('权限不存在');
    }

    const children = await this.prisma.permission.count({
      where: { parentId: id, deletedAt: null },
    });
    if (children > 0) {
      throw new NotFoundException('存在子权限，无法删除');
    }

    await this.prisma.permission.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  private buildTree(items: any[]): any[] {
    const map = new Map<string, any>();
    const roots: any[] = [];

    items.forEach((item) => {
      map.set(item.id, { ...item, children: [] });
    });

    items.forEach((item) => {
      const node = map.get(item.id);
      if (item.parentId && map.has(item.parentId)) {
        map.get(item.parentId).children.push(node);
      } else if (!item.parentId) {
        roots.push(node);
      }
    });

    return roots;
  }
}
