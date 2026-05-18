import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';

/**
 * 事务性 Outbox Service
 * 用于跨模块最终一致性保障
 */
@Injectable()
export class OutboxService {
  constructor(private prisma: PrismaService) {}

  /** 写入 outbox 消息（在业务事务内调用） */
  async emit(aggregateType: string, aggregateId: string, eventType: string, payload: any) {
    return this.prisma.outboxMessage.create({
      data: {
        aggregateType,
        aggregateId,
        eventType,
        payload,
      },
    });
  }

  /** 轮询待发送消息 */
  async pollPending(batchSize = 10) {
    return this.prisma.outboxMessage.findMany({
      where: {
        status: 'PENDING',
        retryCount: { lt: 3 }, // maxRetries 硬编码，避免依赖 Prisma 内部 API
      },
      orderBy: { createdAt: 'asc' },
      take: batchSize,
    });
  }

  /** 标记消息为已发送 */
  async markSent(id: string) {
    return this.prisma.outboxMessage.update({
      where: { id },
      data: { status: 'SENT', processedAt: new Date() },
    });
  }

  /** 标记消息为失败 */
  async markFailed(id: string) {
    return this.prisma.outboxMessage.update({
      where: { id },
      data: { status: 'FAILED' },
    });
  }

  /** 递增重试计数 */
  async incrementRetry(id: string) {
    return this.prisma.outboxMessage.update({
      where: { id },
      data: { retryCount: { increment: 1 } },
    });
  }
}
