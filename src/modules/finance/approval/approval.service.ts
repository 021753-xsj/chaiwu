import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { QueryApprovalRequestDto } from './dto/query-request.dto';

@Injectable()
export class ApprovalService {
  constructor(private prisma: PrismaService) {}

  /** 获取待审批列表（按审批人查询） */
  async getPendingApprovals(approverId: string, page = 1, pageSize = 10) {
    // 查找审批人为当前用户的待审批请求
    const records = await this.prisma.approvalRecord.findMany({
      where: { approverId, action: 'APPROVE' },
      select: { requestId: true },
    });
    const requestIds = records.map((r) => r.requestId);

    // 找待审批 + 当前节点审批人匹配当前用户的请求
    const where: any = {
      status: 'PENDING',
      deletedAt: null,
    };

    const [list, total] = await Promise.all([
      this.prisma.approvalRequest.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          workflow: { select: { name: true } },
          records: {
            include: { approver: { select: { id: true, realName: true } } },
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.approvalRequest.count({ where }),
    ]);

    return { list, total, page, pageSize };
  }

  /** 获取用户提交的审批历史 */
  async getMyHistory(applicantId: string, query: QueryApprovalRequestDto) {
    const { status, sourceType, page = 1, pageSize = 10 } = query;
    const where: any = { applicantId, deletedAt: null };

    if (status) where.status = status;
    if (sourceType) where.sourceType = sourceType;

    const [list, total] = await Promise.all([
      this.prisma.approvalRequest.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          workflow: { select: { name: true } },
          records: {
            include: { approver: { select: { id: true, realName: true } } },
            orderBy: { createdAt: 'desc' },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.approvalRequest.count({ where }),
    ]);

    return { list, total, page, pageSize };
  }

  /** 审批请求详情 */
  async getRequestDetail(id: string) {
    const request = await this.prisma.approvalRequest.findUnique({
      where: { id },
      include: {
        workflow: { select: { name: true, code: true } },
        records: {
          include: { approver: { select: { id: true, realName: true } } },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!request || request.deletedAt) {
      throw new NotFoundException('审批请求不存在');
    }
    return request;
  }

  /** 统计（待办数量） */
  async getStats(approverId: string) {
    const pendingCount = await this.prisma.approvalRequest.count({
      where: { status: 'PENDING', deletedAt: null },
    });

    return { pendingCount };
  }
}
