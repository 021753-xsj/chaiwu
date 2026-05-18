import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';

/**
 * 审批人解析器
 * 根据节点配置解析实际审批人
 */
@Injectable()
export class NodeResolverService {
  constructor(private prisma: PrismaService) {}

  async resolveAssignees(node: { config: any; nodeType: string }, formData?: Record<string, any>): Promise<string[]> {
    if (node.nodeType !== 'APPROVER') return [];

    const config = typeof node.config === 'string' ? JSON.parse(node.config) : node.config;
    const assigneeType = config.assigneeType || 'FIXED';

    switch (assigneeType) {
      case 'FIXED':
        return this.resolveFixed(config.assigneeIds || []);
      case 'ROLE':
        return this.resolveByRole(config.roleCode);
      case 'DEPARTMENT':
        return this.resolveByDepartment(formData?.departmentId);
      case 'FORM':
        return this.resolveFromForm(config.fieldName, formData);
      default:
        return [];
    }
  }

  private async resolveFixed(assigneeIds: string[]): Promise<string[]> {
    const users = await this.prisma.user.findMany({
      where: { id: { in: assigneeIds }, status: 1, deletedAt: null },
      select: { id: true },
    });
    return users.map((u) => u.id);
  }

  private async resolveByRole(roleCode: string): Promise<string[]> {
    const role = await this.prisma.role.findUnique({
      where: { name: roleCode },
      include: { users: { include: { user: { select: { id: true } } } } },
    });
    if (!role) throw new NotFoundException(`角色 ${roleCode} 不存在`);
    return role.users.map((ur) => ur.user.id);
  }

  private async resolveByDepartment(departmentId?: string): Promise<string[]> {
    if (!departmentId) return [];

    // 递归向上找部门负责人
    const findLeader = async (deptId: string): Promise<string[]> => {
      const dept = await this.prisma.department.findUnique({
        where: { id: deptId },
      });
      if (!dept) return [];

      if (dept.leader) {
        const users = await this.prisma.user.findMany({
          where: { realName: dept.leader, status: 1, deletedAt: null },
          select: { id: true },
        });
        if (users.length > 0) return users.map((u) => u.id);
      }

      // 递归上级
      if (dept.parentId) return findLeader(dept.parentId);
      return [];
    };

    return findLeader(departmentId);
  }

  private async resolveFromForm(fieldName?: string, formData?: Record<string, any>): Promise<string[]> {
    if (!fieldName || !formData) return [];
    const value = formData[fieldName];
    if (!value) return [];
    if (Array.isArray(value)) return value;
    return [value];
  }
}
