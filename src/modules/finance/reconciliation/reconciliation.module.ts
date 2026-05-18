import { Module } from '@nestjs/common';
import { ReconciliationController } from './reconciliation.controller';
import { ReconciliationService } from './reconciliation.service';
import { BankStatementService } from './bank-statement.service';
import { MatchingEngineService } from './matching-engine.service';

@Module({
  controllers: [ReconciliationController],
  providers: [ReconciliationService, BankStatementService, MatchingEngineService],
  exports: [ReconciliationService, BankStatementService, MatchingEngineService],
})
export class ReconciliationModule {}
