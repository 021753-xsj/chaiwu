import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { CreateWorkflowDto, CreateWorkflowNodeDto } from './dto/create-workflow.dto';

@Injectable()
export class ApprovalWorkflowService {
  constructor(private prisma: PrismaService) {}

  async create(dto: CreateWorkflowDto) {
    return this.prisma.$transaction(async (tx) => {
      const workflow = await tx.approvalWorkflow.create({
        data: {
          name: dto.name,
          code: dto.code,
          description: dto.description,
          triggerType: dto.triggerType as any,
          triggerCondition: dto.triggerCondition || undefined,
          isActive: dto.isActive ?? true,
          createdBy: 'SYSTEM',
          nodes: dto.nodes?.length
            ? { create: dto.nodes.map((n) => ({
                parentNodeId: n.parentNodeId,
                nodeType: n.nodeType as any,
                nodeName: n.nodeName,
                sortOrder: n.sortOrder,
                config: n.config || {},
              })) }
            : undefined,
        },
        include: { nodes: { orderBy: { sortOrder: 'asc' } } },
      });
      return workflow;
    });
  }

  async findAll() {
    return this.prisma.approvalWorkflow.findMany({
      where: { deletedAt: null },
      include: { _count: { select: { nodes: true } } },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string) {
    const workflow = await this.prisma.approvalWorkflow.findUnique({
      where: { id },
      include: { nodes: { orderBy: { sortOrder: 'asc' } } },
    });
    if (!workflow || workflow.deletedAt) throw new NotFoundException('审批流程不存在');
    return workflow;
  }

  async update(id: string, dto: Partial<CreateWorkflowDto>) {
    await this.findOne(id);
    return this.prisma.$transaction(async (tx) => {
      if (dto.nodes) {
        await tx.approvalWorkflowNode.deleteMany({ where: { workflowId: id } });
      }
      return tx.approvalWorkflow.update({
        where: { id },
        data: {
          ...(dto.name && { name: dto.name }),
          ...(dto.description !== undefined && { description: dto.description }),
          ...(dto.isActive !== undefined && { isActive: dto.isActive }),
          ...(dto.triggerCondition && { triggerCondition: dto.triggerCondition }),
          ...(dto.nodes && {
            nodes: { create: dto.nodes.map((n) => ({
              parentNodeId: n.parentNodeId,
              nodeType: n.nodeType as any,
              nodeName: n.nodeName,
              sortOrder: n.sortOrder,
              config: n.config || {},
            })) },
          }),
        },
        include: { nodes: { orderBy: { sortOrder: 'asc' } } },
      });
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.approvalWorkflow.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  /** 根据触发类型和条件查找匹配的流程 */
  async findMatchingWorkflow(triggerType: string, formData?: Record<string, any>) {
    const workflows = await this.prisma.approvalWorkflow.findMany({
      where: {
        triggerType: triggerType as any,
        isActive: true,
        deletedAt: null,
      },
      include: { nodes: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { createdAt: 'desc' },
    });

    // 按 triggerCondition 匹配
    for (const wf of workflows) {
      if (this.matchesCondition(wf.triggerCondition as any, formData)) {
        return wf;
      }
    }

    return workflows[0] || null;
  }

  private matchesCondition(condition: Record<string, any> | null, formData?: Record<string, any>): boolean {
    if (!condition || Object.keys(condition).length === 0) return true;
    if (!formData) return false;

    for (const [key, rule] of Object.entries(condition)) {
      const value = formData[key];
      const r = rule as Record<string, any>;

      if (r.min !== undefined && value < r.min) return false;
      if (r.max !== undefined && value > r.max) return false;
      if (r.equals !== undefined && value !== r.equals) return false;
      if (r.in && !(r.in as any[]).includes(value)) return false;
    }
    return true;
  }
}
