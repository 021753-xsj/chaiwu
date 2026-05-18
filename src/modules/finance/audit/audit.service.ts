import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../prisma/prisma.service';
import { RequestContextService } from '../finance-core/request-context.service';
import { IAuditLogInput } from '../finance-core/interfaces/audit.interface';

@Injectable()
export class AuditService {
  constructor(
    private prisma: PrismaService,
    private requestContext: RequestContextService,
  ) {}

  /** 显式写入审计日志（用于领域事件） */
  async log(input: IAuditLogInput, tx?: Prisma.TransactionClient) {
    const user = this.requestContext.getCurrentUser();
    const orm = tx || this.prisma;

    const date = new Date();
    const auditNo = `AUD${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}${String(Date.now()).slice(-6)}`;

    return orm.auditLog.create({
      data: {
        auditNo,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        entityNo: input.entityNo,
        operatorId: user?.userId || 'SYSTEM',
        operatorName: user?.realName || user?.username || 'SYSTEM',
        changes: input.changes ? JSON.parse(JSON.stringify(input.changes)) : Prisma.JsonNull,
        snapshotBefore: input.snapshotBefore ? JSON.parse(JSON.stringify(input.snapshotBefore)) : Prisma.JsonNull,
        snapshotAfter: input.snapshotAfter ? JSON.parse(JSON.stringify(input.snapshotAfter)) : Prisma.JsonNull,
      },
    });
  }

  /** 查询审计日志 */
  async findAll(params: {
    entityType?: string;
    entityId?: string;
    operatorId?: string;
    action?: string;
    page?: number;
    pageSize?: number;
  }) {
    const { entityType, entityId, operatorId, action, page = 1, pageSize = 20 } = params;
    const where: any = {};

    if (entityType) where.entityType = entityType;
    if (entityId) where.entityId = entityId;
    if (operatorId) where.operatorId = operatorId;
    if (action) where.action = action;

    const [list, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return { list, total, page, pageSize };
  }
}
