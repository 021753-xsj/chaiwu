import { Controller, Get, Query, Param } from '@nestjs/common';
import { CashFlowService } from './cash-flow.service';
import { BankAccountService } from './bank-account.service';
import { QueryCashFlowDto } from './dto/query-cash-flow.dto';

@Controller('finance/cash-flow')
export class CashFlowController {
  constructor(
    private readonly cashFlowService: CashFlowService,
    private readonly bankAccountService: BankAccountService,
  ) {}

  @Get()
  findAll(@Query() query: QueryCashFlowDto) {
    return this.cashFlowService.findAll(query);
  }

  @Get('balances')
  getBalances() {
    return this.bankAccountService.getAllBalances();
  }

  @Get('balances/:id')
  getBalance(@Param('id') id: string) {
    return this.bankAccountService.getBalance(id);
  }

  @Get('summary/:bankAccountId')
  getSummary(
    @Param('bankAccountId') bankAccountId: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.cashFlowService.getSummary(bankAccountId, startDate, endDate);
  }
}
