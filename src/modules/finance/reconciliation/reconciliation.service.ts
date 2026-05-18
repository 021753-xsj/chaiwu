import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import { CreateAdjustmentDto } from './dto/adjustment.dto';

@Injectable()
export class ReconciliationService {
  constructor(private prisma: PrismaService) {}

  /** 创建差异调整 */
  async createAdjustment(dto: CreateAdjustmentDto) {
    return this.prisma.reconciliationAdjustment.create({
      data: {
        matchId: dto.matchId,
        adjustmentType: dto.adjustmentType as any,
        description: dto.description,
        amount: dto.amount,
        resolution: dto.resolution || 'PENDING',
      },
    });
  }

  /** 解决差异 */
  async resolveAdjustment(id: string, resolution: string, resolvedBy: string) {
    return this.prisma.reconciliationAdjustment.update({
      where: { id },
      data: {
        resolution,
        resolvedBy,
        resolvedAt: new Date(),
      },
    });
  }

  /** 获取所有匹配结果 */
  async getMatches(page = 1, pageSize = 20) {
    const [list, total] = await Promise.all([
      this.prisma.reconciliationMatch.findMany({
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          adjustments: true,
        },
        orderBy: { matchedAt: 'desc' },
      }),
      this.prisma.reconciliationMatch.count(),
    ]);

    return { list, total, page, pageSize };
  }

  /** 待处理差异 */
  async getPendingAdjustments() {
    return this.prisma.reconciliationAdjustment.findMany({
      where: { resolution: 'PENDING' },
      include: { match: { select: { id: true, matchStatus: true, amountDifference: true } } },
    });
  }
}
