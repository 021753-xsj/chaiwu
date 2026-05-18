import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateDepartmentDto } from './dto/create-department.dto';
import { UpdateDepartmentDto } from './dto/update-department.dto';

@Injectable()
export class DepartmentsService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateDepartmentDto) {
    return this.prisma.department.create({
      data: dto,
    });
  }

  async findAll() {
    const departments = await this.prisma.department.findMany({
      where: { deletedAt: null },
      include: {
        parent: { select: { id: true, name: true } },
      },
      orderBy: [{ sort: 'asc' }, { createdAt: 'asc' }],
    });

    return this.buildTree(departments);
  }

  async findOne(id: string) {
    const department = await this.prisma.department.findUnique({
      where: { id },
      include: {
        parent: { select: { id: true, name: true } },
        children: { where: { deletedAt: null } },
      },
    });

    if (!department || department.deletedAt) {
      throw new NotFoundException('部门不存在');
    }

    return department;
  }

  async update(id: string, dto: UpdateDepartmentDto) {
    const dept = await this.prisma.department.findUnique({ where: { id } });
    if (!dept || dept.deletedAt) {
      throw new NotFoundException('部门不存在');
    }

    return this.prisma.department.update({
      where: { id },
      data: dto,
    });
  }

  async remove(id: string) {
    const dept = await this.prisma.department.findUnique({ where: { id } });
    if (!dept || dept.deletedAt) {
      throw new NotFoundException('部门不存在');
    }

    // 检查是否有子部门
    const children = await this.prisma.department.count({
      where: { parentId: id, deletedAt: null },
    });
    if (children > 0) {
      throw new NotFoundException('存在子部门，无法删除');
    }

    // 检查是否有关联用户
    const userCount = await this.prisma.user.count({
      where: { departmentId: id, deletedAt: null },
    });
    if (userCount > 0) {
      throw new NotFoundException('部门下存在用户，无法删除');
    }

    await this.prisma.department.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  private buildTree(departments: any[]): any[] {
    const map = new Map<string, any>();
    const roots: any[] = [];

    departments.forEach((dept) => {
      map.set(dept.id, { ...dept, children: [] });
    });

    departments.forEach((dept) => {
      const node = map.get(dept.id);
      if (dept.parentId && map.has(dept.parentId)) {
        map.get(dept.parentId).children.push(node);
      } else if (!dept.parentId) {
        roots.push(node);
      }
    });

    return roots;
  }
}
