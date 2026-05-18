import { Module } from '@nestjs/common';
import { PaymentController } from './payment.controller';
import { PaymentService } from './payment.service';
import { ReceiptController } from './receipt.controller';
import { ReceiptService } from './receipt.service';
import { CashFlowController } from './cash-flow.controller';
import { CashFlowService } from './cash-flow.service';
import { BankAccountService } from './bank-account.service';

@Module({
  controllers: [PaymentController, ReceiptController, CashFlowController],
  providers: [PaymentService, ReceiptService, CashFlowService, BankAccountService],
  exports: [PaymentService, ReceiptService, CashFlowService, BankAccountService],
})
export class CashFlowModule {}
