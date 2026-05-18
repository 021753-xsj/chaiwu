import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';

@Injectable()
export class RolesService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateRoleDto) {
    const { menuIds, permissionIds, ...roleData } = dto;

    return this.prisma.role.create({
      data: {
        ...roleData,
        menus: menuIds?.length
          ? { create: menuIds.map((menuId) => ({ menuId })) }
          : undefined,
        permissions: permissionIds?.length
          ? { create: permissionIds.map((permissionId) => ({ permissionId })) }
          : undefined,
      },
      include: {
        menus: { include: { menu: true } },
        permissions: { include: { permission: true } },
      },
    });
  }

  async findAll() {
    return this.prisma.role.findMany({
      where: { deletedAt: null },
      include: {
        _count: { select: { users: true } },
      },
      orderBy: { sort: 'asc' },
    });
  }

  async findOne(id: string) {
    const role = await this.prisma.role.findUnique({
      where: { id },
      include: {
        menus: { include: { menu: true } },
        permissions: { include: { permission: true } },
      },
    });

    if (!role || role.deletedAt) {
      throw new NotFoundException('角色不存在');
    }

    return role;
  }

  async update(id: string, dto: UpdateRoleDto) {
    const role = await this.prisma.role.findUnique({ where: { id } });
    if (!role || role.deletedAt) {
      throw new NotFoundException('角色不存在');
    }

    const { menuIds, permissionIds, ...updateData } = dto as any;

    if (menuIds) {
      await this.prisma.roleMenu.deleteMany({ where: { roleId: id } });
      await this.prisma.roleMenu.createMany({
        data: menuIds.map((menuId) => ({ roleId: id, menuId })),
      });
    }

    if (permissionIds) {
      await this.prisma.rolePermission.deleteMany({ where: { roleId: id } });
      await this.prisma.rolePermission.createMany({
        data: permissionIds.map((permissionId) => ({ roleId: id, permissionId })),
      });
    }

    return this.prisma.role.update({
      where: { id },
      data: updateData,
      include: {
        menus: { include: { menu: true } },
        permissions: { include: { permission: true } },
      },
    });
  }

  async remove(id: string) {
    const role = await this.prisma.role.findUnique({ where: { id } });
    if (!role || role.deletedAt) {
      throw new NotFoundException('角色不存在');
    }

    await this.prisma.role.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  async assignMenus(id: string, menuIds: string[]) {
    await this.prisma.roleMenu.deleteMany({ where: { roleId: id } });
    await this.prisma.roleMenu.createMany({
      data: menuIds.map((menuId) => ({ roleId: id, menuId })),
    });
    return this.findOne(id);
  }

  async assignPermissions(id: string, permissionIds: string[]) {
    await this.prisma.rolePermission.deleteMany({ where: { roleId: id } });
    await this.prisma.rolePermission.createMany({
      data: permissionIds.map((permissionId) => ({ roleId: id, permissionId })),
    });
    return this.findOne(id);
  }
}
