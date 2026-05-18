import { Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { QueryUserDto } from './dto/query-user.dto';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateUserDto) {
    const hashedPassword = await bcrypt.hash(dto.password, 10);
    const { roleIds, ...userData } = dto;

    const user = await this.prisma.user.create({
      data: {
        ...userData,
        password: hashedPassword,
        roles: roleIds?.length
          ? {
              create: roleIds.map((roleId) => ({ roleId })),
            }
          : undefined,
      },
      include: {
        department: true,
        roles: { include: { role: true } },
      },
    });

    const { password, ...result } = user;
    return result;
  }

  async findAll(query: QueryUserDto) {
    const { page = 1, pageSize = 10, username, realName, status, departmentId } = query;
    const skip = (page - 1) * pageSize;

    const where: any = { deletedAt: null };
    if (username) where.username = { contains: username };
    if (realName) where.realName = { contains: realName };
    if (status !== undefined) where.status = status;
    if (departmentId) where.departmentId = departmentId;

    const [list, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take: pageSize,
        include: {
          department: true,
          roles: { include: { role: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.user.count({ where }),
    ]);

    const sanitizedList = list.map(({ password, ...rest }) => rest);

    return { list: sanitizedList, total, page, pageSize };
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        department: true,
        roles: { include: { role: true } },
      },
    });

    if (!user || user.deletedAt) {
      throw new NotFoundException('用户不存在');
    }

    const { password, ...result } = user;
    return result;
  }

  async update(id: string, dto: UpdateUserDto) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user || user.deletedAt) {
      throw new NotFoundException('用户不存在');
    }

    const { roleIds, ...updateData } = dto as any;

    if ((updateData as any).password) {
      (updateData as any).password = await bcrypt.hash((updateData as any).password, 10);
    }

    // 如果需要更新角色
    if (roleIds) {
      await this.prisma.userRole.deleteMany({ where: { userId: id } });
      await this.prisma.userRole.createMany({
        data: roleIds.map((roleId) => ({ userId: id, roleId })),
      });
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data: updateData,
      include: {
        department: true,
        roles: { include: { role: true } },
      },
    });

    const { password, ...result } = updated;
    return result;
  }

  async remove(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user || user.deletedAt) {
      throw new NotFoundException('用户不存在');
    }

    // 软删除
    await this.prisma.user.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  async updateStatus(id: string, status: number) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user || user.deletedAt) {
      throw new NotFoundException('用户不存在');
    }

    return this.prisma.user.update({
      where: { id },
      data: { status },
    });
  }

  async updateRoles(id: string, roleIds: string[]) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user || user.deletedAt) {
      throw new NotFoundException('用户不存在');
    }

    await this.prisma.userRole.deleteMany({ where: { userId: id } });
    await this.prisma.userRole.createMany({
      data: roleIds.map((roleId) => ({ userId: id, roleId })),
    });

    return this.findOne(id);
  }
}
