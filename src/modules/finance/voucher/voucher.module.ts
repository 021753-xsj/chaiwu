import { Module } from '@nestjs/common';
import { VoucherController } from './voucher.controller';
import { AccountSubjectService } from './account-subject.service';
import { FiscalPeriodService } from './fiscal-period.service';
import { VoucherService } from './voucher.service';
import { VoucherGenerationService } from './voucher-generation.service';

@Module({
  controllers: [VoucherController],
  providers: [AccountSubjectService, FiscalPeriodService, VoucherService, VoucherGenerationService],
  exports: [AccountSubjectService, FiscalPeriodService, VoucherService, VoucherGenerationService],
})
export class VoucherModule {}
