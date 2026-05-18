import { Injectable, Logger } from '@nestjs/common';
import { OutboxService } from './outbox.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { BudgetControlService } from '../budget/budget-control.service';

/**
 * Outbox 消息中继
 * 轮询待发送消息并分发到对应处理器
 * 可通过 Controller 端点触发，或外部 Cron Job 定期调用
 */
@Injectable()
export class OutboxRelay {
  private readonly logger = new Logger(OutboxRelay.name);

  constructor(
    private outbox: OutboxService,
    private prisma: PrismaService,
    private budgetControl: BudgetControlService,
  ) {}

  /** 轮询处理待发送消息 */
  async poll() {
    const messages = await this.outbox.pollPending(10);

    for (const msg of messages) {
      try {
        await this.dispatch(msg.eventType, msg.payload as any);
        await this.outbox.markSent(msg.id);
      } catch (err) {
        this.logger.warn(`Outbox 消息处理失败: ${msg.id}`, (err as Error).message);
        await this.outbox.incrementRetry(msg.id);

        const updated = await this.prisma.outboxMessage.findUnique({ where: { id: msg.id } });
        if (updated && updated.retryCount >= updated.maxRetries) {
          await this.outbox.markFailed(msg.id);
        }
      }
    }
  }

  private async dispatch(eventType: string, payload: any) {
    switch (eventType) {
      case 'PAYMENT_COMPLETED':
        // 付款完成 → 消耗预算
        if (payload.budgetItemId) {
          await this.budgetControl.consume({
            budgetItemId: payload.budgetItemId,
            amount: payload.amount,
            sourceType: 'PAYMENT',
            sourceId: payload.sourceId,
            sourceNo: payload.sourceNo,
            description: `付款完成消耗预算: ${payload.sourceNo}`,
          });
        }
        break;

      case 'REIMBURSEMENT_CANCELLED':
        // 报销撤销 → 解冻预算
        if (payload.budgetItemId) {
          await this.budgetControl.unfreeze({
            budgetItemId: payload.budgetItemId,
            amount: payload.amount,
            sourceType: 'REIMBURSEMENT',
            sourceId: payload.sourceId,
            sourceNo: payload.sourceNo,
            description: `报销撤销解冻预算: ${payload.sourceNo}`,
          });
        }
        break;

      default:
        this.logger.warn(`未知事件类型: ${eventType}`);
    }
  }
}
