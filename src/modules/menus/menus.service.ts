import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateMenuDto } from './dto/create-menu.dto';
import { UpdateMenuDto } from './dto/update-menu.dto';

@Injectable()
export class MenusService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateMenuDto) {
    return this.prisma.menu.create({ data: dto });
  }

  async findTree() {
    const menus = await this.prisma.menu.findMany({
      where: { deletedAt: null },
      orderBy: [{ sort: 'asc' }, { createdAt: 'asc' }],
    });
    return this.buildTree(menus);
  }

  async findOne(id: string) {
    const menu = await this.prisma.menu.findUnique({
      where: { id },
      include: {
        parent: { select: { id: true, name: true } },
        children: { where: { deletedAt: null } },
      },
    });

    if (!menu || menu.deletedAt) {
      throw new NotFoundException('菜单不存在');
    }

    return menu;
  }

  async update(id: string, dto: UpdateMenuDto) {
    const menu = await this.prisma.menu.findUnique({ where: { id } });
    if (!menu || menu.deletedAt) {
      throw new NotFoundException('菜单不存在');
    }

    return this.prisma.menu.update({ where: { id }, data: dto });
  }

  async remove(id: string) {
    const menu = await this.prisma.menu.findUnique({ where: { id } });
    if (!menu || menu.deletedAt) {
      throw new NotFoundException('菜单不存在');
    }

    const children = await this.prisma.menu.count({
      where: { parentId: id, deletedAt: null },
    });
    if (children > 0) {
      throw new NotFoundException('存在子菜单，无法删除');
    }

    await this.prisma.menu.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  async findByRoleId(roleId: string) {
    const roleMenus = await this.prisma.roleMenu.findMany({
      where: { roleId },
      include: { menu: true },
    });

    const menus = roleMenus.map((rm) => rm.menu);
    return this.buildTree(menus);
  }

  private buildTree(menus: any[]): any[] {
    const map = new Map<string, any>();
    const roots: any[] = [];

    menus.forEach((menu) => {
      map.set(menu.id, { ...menu, children: [] });
    });

    menus.forEach((menu) => {
      const node = map.get(menu.id);
      if (menu.parentId && map.has(menu.parentId)) {
        map.get(menu.parentId).children.push(node);
      } else if (!menu.parentId) {
        roots.push(node);
      }
    });

    return roots;
  }
}
