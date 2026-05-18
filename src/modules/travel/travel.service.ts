import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateTravelApplicationDto } from './dto/create-travel.dto';
import { UpdateTravelApplicationDto } from './dto/update-travel.dto';
import { QueryTravelApplicationDto } from './dto/query-travel.dto';
import { CreateTravelApprovalDto } from './dto/create-approval.dto';
import { TravelStatus, ApprovalStatus } from '@prisma/client';

@Injectable()
export class TravelService {
  constructor(private prisma: PrismaService) {}

  /**
   * 状态流转规则
   */
  private readonly statusTransitions: Record<TravelStatus, TravelStatus[]> = {
    [TravelStatus.DRAFT]: [TravelStatus.PENDING],
    [TravelStatus.PENDING]: [TravelStatus.APPROVED, TravelStatus.REJECTED, TravelStatus.CANCELLED],
    [TravelStatus.APPROVED]: [TravelStatus.SETTLED],
    [TravelStatus.REJECTED]: [TravelStatus.DRAFT],
    [TravelStatus.CANCELLED]: [],
    [TravelStatus.SETTLED]: [],
  };

  private validateTransition(current: TravelStatus, next: TravelStatus) {
    const allowed = this.statusTransitions[current];
    if (!allowed || !allowed.includes(next)) {
      throw new BadRequestException(
        `状态不能从 ${current} 变更为 ${next}`,
      );
    }
  }

  // ==================== 申请单 ====================

  async create(dto: CreateTravelApplicationDto, userId: string) {
    const { budgets, ...data } = dto;

    return this.prisma.travelApplication.create({
      data: {
        ...data,
        departureDate: new Date(data.departureDate),
        returnDate: new Date(data.returnDate),
        applicantId: userId,
        status: TravelStatus.DRAFT,
        budgets: budgets?.length
          ? { create: budgets.map((b) => ({ category: b.category, estimatedAmount: b.estimatedAmount, description: b.description })) }
          : undefined,
      },
      include: {
        applicant: { select: { id: true, realName: true, username: true, department: true } },
        approvals: { include: { approver: { select: { id: true, realName: true } } } },
        budgets: true,
      },
    });
  }

  async findAll(query: QueryTravelApplicationDto) {
    const { page = 1, pageSize = 10, keyword, status, applicantId, startDate, endDate } = query;
    const skip = (page - 1) * pageSize;

    const where: any = { deletedAt: null };
    if (status) where.status = status;
    if (applicantId) where.applicantId = applicantId;
    if (keyword) {
      where.OR = [
        { title: { contains: keyword } },
        { destination: { contains: keyword } },
      ];
    }
    if (startDate || endDate) {
      where.departureDate = {};
      if (startDate) where.departureDate.gte = new Date(startDate);
      if (endDate) where.departureDate.lte = new Date(endDate);
    }

    const [list, total] = await Promise.all([
      this.prisma.travelApplication.findMany({
        where,
        skip,
        take: pageSize,
        include: {
          applicant: { select: { id: true, realName: true, username: true, department: true } },
          approvals: {
            include: { approver: { select: { id: true, realName: true } } },
            orderBy: { level: 'asc' },
          },
          budgets: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.travelApplication.count({ where }),
    ]);

    return { list, total, page, pageSize };
  }

  async findOne(id: string) {
    const app = await this.prisma.travelApplication.findUnique({
      where: { id },
      include: {
        applicant: { select: { id: true, realName: true, username: true, department: true } },
        approvals: {
          include: { approver: { select: { id: true, realName: true } } },
          orderBy: { level: 'asc' },
        },
        budgets: true,
      },
    });

    if (!app || app.deletedAt) {
      throw new NotFoundException('申请不存在');
    }
    return app;
  }

  async update(id: string, dto: UpdateTravelApplicationDto, userId: string) {
    const app = await this.findOne(id);

    if (app.status !== TravelStatus.DRAFT) {
      throw new BadRequestException('只有草稿状态的申请可以编辑');
    }
    if (app.applicantId !== userId) {
      throw new ForbiddenException('只能编辑自己的申请');
    }

    const { budgets, ...data } = dto;

    return this.prisma.$transaction(async (tx) => {
      // 预算更新需在事务内完成，防止部分失败导致数据不一致
      if (budgets) {
        await tx.travelBudget.deleteMany({ where: { applicationId: id } });
      }

      return tx.travelApplication.update({
        where: { id },
        data: {
          ...data,
          ...(data.departureDate ? { departureDate: new Date(data.departureDate) } : {}),
          ...(data.returnDate ? { returnDate: new Date(data.returnDate) } : {}),
          budgets: budgets?.length
            ? { create: budgets.map((b) => ({ category: b.category, estimatedAmount: b.estimatedAmount, description: b.description })) }
            : undefined,
        },
        include: {
          applicant: { select: { id: true, realName: true, username: true, department: true } },
          approvals: { include: { approver: { select: { id: true, realName: true } } } },
          budgets: true,
        },
      });
    });
  }

  async remove(id: string, userId: string) {
    const app = await this.findOne(id);

    if (app.applicantId !== userId) {
      throw new ForbiddenException('只能删除自己的申请');
    }

    await this.prisma.travelApplication.update({
      where: { id },
      data: { deletedAt: new Date() },
    });
  }

  async submit(id: string, userId: string) {
    const app = await this.findOne(id);

    if (app.applicantId !== userId) {
      throw new ForbiddenException('只能提交自己的申请');
    }

    this.validateTransition(app.status, TravelStatus.PENDING);

    return this.prisma.travelApplication.update({
      where: { id },
      data: { status: TravelStatus.PENDING },
      include: {
        applicant: { select: { id: true, realName: true, username: true, department: true } },
        approvals: { include: { approver: { select: { id: true, realName: true } } } },
        budgets: true,
      },
    });
  }

  async cancel(id: string, userId: string) {
    const app = await this.findOne(id);

    if (app.applicantId !== userId) {
      throw new ForbiddenException('只能撤销自己的申请');
    }

    this.validateTransition(app.status, TravelStatus.CANCELLED);

    return this.prisma.travelApplication.update({
      where: { id },
      data: { status: TravelStatus.CANCELLED },
    });
  }

  // ==================== 审批 ====================

  async createApproval(dto: CreateTravelApprovalDto, approverId: string) {
    const app = await this.findOne(dto.applicationId);

    if (app.status !== TravelStatus.PENDING) {
      throw new BadRequestException('只有待审批的申请可以审批');
    }

    return this.prisma.$transaction(async (tx) => {
      // 在事务内检查重复审批，避免并发问题
      const existing = await tx.travelApproval.findFirst({
        where: { applicationId: dto.applicationId, approverId, status: { not: ApprovalStatus.PENDING } },
      });
      if (existing) {
        throw new BadRequestException('您已经审批过此申请');
      }

      // 在事务内计算当前审批级别，避免并发冲突
      const currentLevel = await tx.travelApproval.count({
        where: { applicationId: dto.applicationId },
      });

      const approval = await tx.travelApproval.create({
        data: {
          applicationId: dto.applicationId,
          approverId,
          status: dto.status,
          comment: dto.comment,
          level: currentLevel + 1,
        },
      });

      // 更新申请状态
      const nextStatus = dto.status === ApprovalStatus.APPROVED
        ? TravelStatus.APPROVED
        : TravelStatus.REJECTED;

      await tx.travelApplication.update({
        where: { id: dto.applicationId },
        data: { status: nextStatus },
      });

      return approval;
    });
  }

  async getApprovals(applicationId: string) {
    return this.prisma.travelApproval.findMany({
      where: { applicationId },
      include: { approver: { select: { id: true, realName: true } } },
      orderBy: { level: 'asc' },
    });
  }

  // ==================== 预算 ====================

  async getBudgets(applicationId: string) {
    await this.findOne(applicationId);
    return this.prisma.travelBudget.findMany({
      where: { applicationId },
    });
  }

  async updateBudget(budgetId: string, data: { actualAmount?: number; description?: string }) {
    const budget = await this.prisma.travelBudget.findUnique({ where: { id: budgetId } });
    if (!budget) throw new NotFoundException('预算项不存在');

    return this.prisma.travelBudget.update({
      where: { id: budgetId },
      data,
    });
  }

  async removeBudget(budgetId: string) {
    const budget = await this.prisma.travelBudget.findUnique({ where: { id: budgetId } });
    if (!budget) throw new NotFoundException('预算项不存在');

    await this.prisma.travelBudget.delete({ where: { id: budgetId } });
    return { message: '删除成功' };
  }

  // ==================== 统计 ====================

  async getStats(userId?: string) {
    const where: any = { deletedAt: null };
    if (userId) where.applicantId = userId;

    const [total, draft, pending, approved, rejected, cancelled, settled] = await Promise.all([
      this.prisma.travelApplication.count({ where }),
      this.prisma.travelApplication.count({ where: { ...where, status: TravelStatus.DRAFT } }),
      this.prisma.travelApplication.count({ where: { ...where, status: TravelStatus.PENDING } }),
      this.prisma.travelApplication.count({ where: { ...where, status: TravelStatus.APPROVED } }),
      this.prisma.travelApplication.count({ where: { ...where, status: TravelStatus.REJECTED } }),
      this.prisma.travelApplication.count({ where: { ...where, status: TravelStatus.CANCELLED } }),
      this.prisma.travelApplication.count({ where: { ...where, status: TravelStatus.SETTLED } }),
    ]);

    return { total, draft, pending, approved, rejected, cancelled, settled };
  }
}
