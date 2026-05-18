import { Controller, Get, Query } from '@nestjs/common';
import { AuditService } from './audit.service';

@Controller('finance/audit-logs')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  findAll(
    @Query('entityType') entityType?: string,
    @Query('entityId') entityId?: string,
    @Query('operatorId') operatorId?: string,
    @Query('action') action?: string,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
  ) {
    return this.auditService.findAll({ entityType, entityId, operatorId, action, page, pageSize });
  }
}
