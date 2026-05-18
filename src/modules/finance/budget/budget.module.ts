import { Module } from '@nestjs/common';
import { BudgetController } from './budget.controller';
import { BudgetService } from './budget.service';
import { BudgetControlService } from './budget-control.service';

@Module({
  controllers: [BudgetController],
  providers: [BudgetService, BudgetControlService],
  exports: [BudgetService, BudgetControlService],
})
export class BudgetModule {}
