import { Module } from '@nestjs/common';
import { ApprovalController } from './approval.controller';
import { ApprovalService } from './approval.service';
import { ApprovalWorkflowService } from './approval-workflow.service';
import { WorkflowEngineService } from './engines/workflow-engine.service';
import { NodeResolverService } from './engines/node-resolver.service';
import { BudgetModule } from '../budget/budget.module';

@Module({
  imports: [BudgetModule],
  controllers: [ApprovalController],
  providers: [
    ApprovalService,
    ApprovalWorkflowService,
    WorkflowEngineService,
    NodeResolverService,
  ],
  exports: [
    ApprovalService,
    ApprovalWorkflowService,
    WorkflowEngineService,
  ],
})
export class ApprovalModule {}
