import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { PrismaService } from '../../../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { ApprovalWorkflowService } from '../approval-workflow.service';
import { NodeResolverService } from './node-resolver.service';
import { BudgetControlService } from '../../budget/budget-control.service';

/**
 * 审批流程引擎
 * 负责：开始流程、遍历节点、条件评估、审批处理、回调用
 */
@Injectable()
export class WorkflowEngineService {
  private readonly logger = new Logger(WorkflowEngineService.name);
  constructor(
    private prisma: PrismaService,
    private workflowService: ApprovalWorkflowService,
    private nodeResolver: NodeResolverService,
    private audit: AuditService,
    private budgetControl: BudgetControlService,
  ) {}

  /**
   * 启动审批流程
   */
  async startWorkflow(params: {
    sourceType: string;
    sourceId: string;
    sourceNo: string;
    title: string;
    applicantId: string;
    departmentId: string;
    totalAmount: number;
    currencyCode?: string;
    formData?: Record<string, any>;
  }) {
    const workflow = await this.workflowService.findMatchingWorkflow(
      params.sourceType,
      { ...params.formData, totalAmount: params.totalAmount, departmentId: params.departmentId },
    );

    if (!workflow) {
      throw new BadRequestException('未找到匹配的审批流程');
    }

    // 根节点（无 parent 的第一个节点）
    const rootNode = workflow.nodes.find((n) => !n.parentNodeId);
    if (!rootNode) {
      throw new BadRequestException('审批流程未配置审批节点');
    }

    return this.prisma.$transaction(async (tx) => {
      const request = await tx.approvalRequest.create({
        data: {
          workflowId: workflow.id,
          sourceType: params.sourceType as any,
          sourceId: params.sourceId,
          sourceNo: params.sourceNo,
          title: params.title,
          applicantId: params.applicantId,
          departmentId: params.departmentId,
          totalAmount: params.totalAmount,
          currencyCode: params.currencyCode || 'CNY',
          status: 'PENDING',
          currentNodeId: rootNode.id,
          formData: params.formData || undefined,
          submittedAt: new Date(),
        },
      });

      return request;
    });
  }

  /**
   * 审批通过
   */
  async approve(requestId: string, approverId: string, comment?: string) {
    return this.processAction(requestId, approverId, 'APPROVE', comment);
  }

  /**
   * 审批驳回
   */
  async reject(requestId: string, approverId: string, comment?: string) {
    return this.processAction(requestId, approverId, 'REJECT', comment);
  }

  private async processAction(
    requestId: string,
    approverId: string,
    action: 'APPROVE' | 'REJECT',
    comment?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const request = await tx.approvalRequest.findUnique({
        where: { id: requestId },
        include: {
          workflow: { include: { nodes: { orderBy: { sortOrder: 'asc' } } } },
        },
      });

      if (!request || request.status !== 'PENDING') {
        throw new BadRequestException('审批请求不存在或已处理');
      }

      if (!request.currentNodeId) {
        throw new BadRequestException('审批流程异常：无当前节点');
      }

      const currentNode = request.workflow.nodes.find((n) => n.id === request.currentNodeId);
      if (!currentNode) {
        throw new BadRequestException('审批流程异常：当前节点不存在');
      }

      // 记录审批操作
      await tx.approvalRecord.create({
        data: {
          requestId,
          nodeId: currentNode.id,
          approverId,
          action: action as any,
          comment,
        },
      });

      if (action === 'REJECT') {
        // 驳回 → 终止流程
        await tx.approvalRequest.update({
          where: { id: requestId },
          data: { status: 'REJECTED', completedAt: new Date(), currentNodeId: null },
        });

        await this.audit.log({
          action: 'REJECT',
          entityType: request.sourceType,
          entityId: request.sourceId,
          entityNo: request.sourceNo,
          snapshotBefore: { approvalStatus: 'PENDING' },
          snapshotAfter: { approvalStatus: 'REJECTED' },
        }, tx);

        return { status: 'REJECTED' };
      }

      // 审批通过 → 检查节点完成状态
      const config = typeof currentNode.config === 'string'
        ? JSON.parse(currentNode.config)
        : currentNode.config;

      const approvalType = config?.type || 'OR'; // OR: 一人通过即可, AND: 会签

      if (approvalType === 'AND') {
        // 会签：检查当前节点所有审批人是否都已经通过
        const allAssignees = await this.nodeResolver.resolveAssignees(
          { config, nodeType: 'APPROVER' },
          request.formData as any,
        );

        const approvedRecords = await tx.approvalRecord.findMany({
          where: { requestId, nodeId: currentNode.id, action: 'APPROVE' },
        });

        // 去重审批人
        const uniqueApproved = new Set(approvedRecords.map((r) => r.approverId));
        const allApproved = allAssignees.every((id) => uniqueApproved.has(id));

        if (!allApproved) {
          // 等待其他审批人
          return { status: 'PENDING', currentNode: currentNode.id };
        }
      }

      // 当前节点完成，进入下一节点
      return this.advanceToNextNode(request, currentNode, tx);
    });
  }

  private async advanceToNextNode(request: any, currentNode: any, tx: any) {
    const nodes = request.workflow.nodes;
    const children = nodes.filter((n: any) => n.parentNodeId === currentNode.id);

    if (children.length === 0) {
      // 没有子节点 → 审批全部完成
      await tx.approvalRequest.update({
        where: { id: request.id },
        data: { status: 'APPROVED', completedAt: new Date(), currentNodeId: null },
      });

      await this.audit.log({
        action: 'APPROVE',
        entityType: request.sourceType,
        entityId: request.sourceId,
        entityNo: request.sourceNo,
        snapshotBefore: { approvalStatus: 'PENDING' },
        snapshotAfter: { approvalStatus: 'APPROVED' },
      }, tx);

      // 审批通过后续处理（预算冻结等），失败不阻断审批完成
      try {
        await this.onWorkflowComplete(request.sourceType, request.sourceId, 'APPROVED', tx);
      } catch (err) {
        this.logger.warn(`审批完成回调失败: sourceType=${request.sourceType} sourceId=${request.sourceId}`, (err as Error).message);
      }

      return { status: 'APPROVED' };
    }

    // 如果有多个子节点（CONDITION 分支）
    if (children.length > 1) {
      const conditionNode = children.find((n: any) => n.nodeType === 'CONDITION');
      if (conditionNode) {
        const matchedChild = await this.evaluateConditionBranch(
          conditionNode,
          request.formData as any,
          nodes,
        );
        const nextNodeId = matchedChild?.id || children[0].id; // 默认走第一个

        await tx.approvalRequest.update({
          where: { id: request.id },
          data: { currentNodeId: nextNodeId },
        });
        return { status: 'PENDING', currentNode: nextNodeId };
      }
    }

    // 单子节点 → 直接进入下一个
    const nextNode = children[0];
    await tx.approvalRequest.update({
      where: { id: request.id },
      data: { currentNodeId: nextNode.id },
    });

    return { status: 'PENDING', currentNode: nextNode.id };
  }

  private async evaluateConditionBranch(conditionNode: any, formData: Record<string, any>, allNodes: any[]) {
    const config = typeof conditionNode.config === 'string'
      ? JSON.parse(conditionNode.config)
      : conditionNode.config;

    const conditions = config.conditions || [];

    for (const cond of conditions) {
      const value = formData?.[cond.field];
      let matched = false;

      switch (cond.operator) {
        case '>': matched = Number(value) > Number(cond.value); break;
        case '>=': matched = Number(value) >= Number(cond.value); break;
        case '<': matched = Number(value) < Number(cond.value); break;
        case '<=': matched = Number(value) <= Number(cond.value); break;
        case '==': matched = String(value) === String(cond.value); break;
        case '!=': matched = String(value) !== String(cond.value); break;
        case 'in': matched = (cond.value as any[])?.includes(value); break;
        default: matched = false;
      }

      if (matched) {
        return allNodes.find((n: any) => n.id === cond.true_branch);
      }
    }

    // 所有条件均不匹配 → 返回条件节点的第一个子节点（默认分支）
    return allNodes.find((n: any) => n.parentNodeId === conditionNode.id);
  }

  /** 审批完成回调（集成其他模块） */
  private async onWorkflowComplete(sourceType: string, sourceId: string, result: string, tx: any) {
    if (sourceType === 'REIMBURSEMENT') {
      // 更新报销单状态
      const status = result === 'APPROVED' ? 'APPROVED' : 'REJECTED';
      await tx.reimbursement.update({
        where: { id: sourceId },
        data: { status },
      });

      if (result === 'APPROVED') {
        // 使用同一事务查询数据并冻结预算，保证原子性
        const reimbursement = await tx.reimbursement.findUnique({
          where: { id: sourceId },
          include: { items: true },
        });

        if (reimbursement && !reimbursement.budgetFrozen) {
          for (const item of reimbursement.items) {
            if (!item.billable) continue;

            const budgetItems = await tx.budgetItem.findMany({
              where: {
                expenseType: item.expenseType,
                budget: {
                  departmentId: reimbursement.departmentId,
                  fiscalYear: new Date().getFullYear(),
                  status: 'APPROVED',
                  deletedAt: null,
                },
              },
              include: { budget: { select: { id: true, budgetNo: true } } },
              orderBy: { createdAt: 'desc' },
              take: 1,
            });

            if (budgetItems.length > 0) {
              // 传入 tx 使 freeze 加入当前事务，避免独立事务造成的不一致
              await this.budgetControl.freeze(
                {
                  budgetItemId: budgetItems[0].id,
                  amount: Number(item.localAmount),
                  sourceType: 'REIMBURSEMENT',
                  sourceId: reimbursement.id,
                  sourceNo: reimbursement.requestNo,
                  description: `报销审批通过：${reimbursement.title}`,
                },
                tx,
              );
            }
          }

          await tx.reimbursement.update({
            where: { id: sourceId },
            data: { budgetFrozen: true },
          });
        }
      }
    }
  }
}
