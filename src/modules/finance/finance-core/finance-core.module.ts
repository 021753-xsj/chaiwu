import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { FinanceCoreService } from './finance-core.service';
import { RequestContextService } from './request-context.service';
import { AuditContextInterceptor } from './audit-context.interceptor';

@Global()
@Module({
  providers: [
    FinanceCoreService,
    RequestContextService,
    { provide: APP_INTERCEPTOR, useClass: AuditContextInterceptor },
  ],
  exports: [FinanceCoreService, RequestContextService],
})
export class FinanceCoreModule {}
