import { Module } from '@nestjs/common';
import { FinanceCoreModule } from './finance-core/finance-core.module';
import { CurrencyModule } from './currency/currency.module';
import { ExchangeRateModule } from './exchange-rate/exchange-rate.module';
import { CostCenterModule } from './cost-center/cost-center.module';
import { ExpenseTypeModule } from './expense-type/expense-type.module';
import { AuditModule } from './audit/audit.module';
import { ReimbursementModule } from './reimbursement/reimbursement.module';
import { ApprovalModule } from './approval/approval.module';
import { BudgetModule } from './budget/budget.module';
import { CashFlowModule } from './cash-flow/cash-flow.module';
import { InvoiceModule } from './invoice/invoice.module';
import { ReconciliationModule } from './reconciliation/reconciliation.module';
import { OutboxModule } from './outbox/outbox.module';
import { VoucherModule } from './voucher/voucher.module';

@Module({
  imports: [
    FinanceCoreModule,
    CurrencyModule,
    ExchangeRateModule,
    CostCenterModule,
    ExpenseTypeModule,
    AuditModule,
    ReimbursementModule,
    ApprovalModule,
    BudgetModule,
    CashFlowModule,
    InvoiceModule,
    ReconciliationModule,
    OutboxModule,
    VoucherModule,
  ],
  exports: [
    FinanceCoreModule,
    CurrencyModule,
    ExchangeRateModule,
    CostCenterModule,
    ExpenseTypeModule,
    AuditModule,
    ReimbursementModule,
    ApprovalModule,
    BudgetModule,
    CashFlowModule,
    InvoiceModule,
    ReconciliationModule,
    OutboxModule,
    VoucherModule,
  ],
})
export class FinanceModule {}
