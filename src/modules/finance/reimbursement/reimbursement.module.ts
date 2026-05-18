import { Module, forwardRef } from '@nestjs/common';
import { ReimbursementController } from './reimbursement.controller';
import { ReimbursementService } from './reimbursement.service';
import { ApprovalModule } from '../approval/approval.module';

@Module({
  imports: [forwardRef(() => ApprovalModule)],
  controllers: [ReimbursementController],
  providers: [ReimbursementService],
  exports: [ReimbursementService],
})
export class ReimbursementModule {}
