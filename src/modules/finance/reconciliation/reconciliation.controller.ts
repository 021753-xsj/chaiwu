import { Controller, Get, Post, Put, Body, Param, Query } from '@nestjs/common';
import { BankStatementService } from './bank-statement.service';
import { MatchingEngineService } from './matching-engine.service';
import { ReconciliationService } from './reconciliation.service';
import { ImportStatementDto } from './dto/import-statement.dto';
import { ManualMatchDto } from './dto/manual-match.dto';
import { CreateAdjustmentDto } from './dto/adjustment.dto';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../../common/decorators/current-user.decorator';

@Controller('finance/reconciliations')
export class ReconciliationController {
  constructor(
    private readonly bankStatementService: BankStatementService,
    private readonly matchingEngine: MatchingEngineService,
    private readonly reconciliationService: ReconciliationService,
  ) {}

  @Post('import-statement')
  importStatement(
    @Body() dto: ImportStatementDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.bankStatementService.import(dto, user.sub);
  }

  @Get('unmatched')
  getUnmatched(
    @Query('bankAccountId') bankAccountId?: string,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
  ) {
    return this.bankStatementService.findUnmatched(bankAccountId, page, pageSize);
  }

  @Post('auto-match')
  autoMatch(@Query('bankAccountId') bankAccountId?: string) {
    return this.matchingEngine.autoMatch(bankAccountId);
  }

  @Post('manual-match')
  manualMatch(
    @Body() dto: ManualMatchDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.matchingEngine.manualMatch({
      ...dto,
      matchedBy: user.sub,
    });
  }

  @Get('matches')
  getMatches(@Query('page') page?: number, @Query('pageSize') pageSize?: number) {
    return this.reconciliationService.getMatches(page, pageSize);
  }

  @Get('report')
  getReport(@Query('bankAccountId') bankAccountId?: string) {
    return this.matchingEngine.getReport(bankAccountId);
  }

  @Post('adjustments')
  createAdjustment(@Body() dto: CreateAdjustmentDto) {
    return this.reconciliationService.createAdjustment(dto);
  }

  @Get('adjustments/pending')
  getPendingAdjustments() {
    return this.reconciliationService.getPendingAdjustments();
  }

  @Put('adjustments/:id/resolve')
  resolveAdjustment(
    @Param('id') id: string,
    @Body() dto: { resolution: string },
    @CurrentUser() user: JwtPayload,
  ) {
    return this.reconciliationService.resolveAdjustment(id, dto.resolution, user.sub);
  }

  @Get('imports')
  getImports(
    @Query('bankAccountId') bankAccountId?: string,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
  ) {
    return this.bankStatementService.findImports(bankAccountId, page, pageSize);
  }
}
