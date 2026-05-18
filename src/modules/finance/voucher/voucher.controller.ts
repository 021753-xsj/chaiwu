import { Controller, Get, Post, Body, Param, Delete, Query } from '@nestjs/common';
import { AccountSubjectService } from './account-subject.service';
import { FiscalPeriodService } from './fiscal-period.service';
import { VoucherService } from './voucher.service';
import { VoucherGenerationService } from './voucher-generation.service';
import { CreateAccountSubjectDto, UpdateAccountSubjectDto } from './dto/create-account-subject.dto';
import { CreateFiscalPeriodDto, ClosePeriodDto } from './dto/create-fiscal-period.dto';
import { CreateVoucherDto, CreateVoucherRuleDto } from './dto/create-voucher.dto';
import { QueryVoucherDto } from './dto/query-voucher.dto';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../../common/decorators/current-user.decorator';

@Controller('finance')
export class VoucherController {
  constructor(
    private readonly subjectService: AccountSubjectService,
    private readonly periodService: FiscalPeriodService,
    private readonly voucherService: VoucherService,
    private readonly generationService: VoucherGenerationService,
  ) {}

  // ── 会计科目 ──
  @Post('account-subjects')
  createSubject(@Body() dto: CreateAccountSubjectDto) {
    return this.subjectService.create(dto);
  }

  @Get('account-subjects')
  findAllSubjects() {
    return this.subjectService.findAll();
  }

  @Get('account-subjects/tree')
  findSubjectTree() {
    return this.subjectService.findTree();
  }

  @Get('account-subjects/:id')
  findOneSubject(@Param('id') id: string) {
    return this.subjectService.findOne(id);
  }

  // ── 财务期间 ──
  @Post('fiscal-periods')
  createPeriods(@Body() dto: CreateFiscalPeriodDto) {
    return this.periodService.createYear(dto);
  }

  @Get('fiscal-periods')
  findAllPeriods(@Query('fiscalYear') fiscalYear?: number) {
    return this.periodService.findAll(fiscalYear);
  }

  @Post('fiscal-periods/close')
  closePeriod(@Body() dto: ClosePeriodDto, @CurrentUser() user: JwtPayload) {
    return this.periodService.closePeriod(dto, user.sub);
  }

  @Post('fiscal-periods/reopen')
  reopenPeriod(@Body() dto: ClosePeriodDto) {
    return this.periodService.reopenPeriod(dto.fiscalYear, dto.periodNumber);
  }

  // ── 凭证 ──
  @Post('vouchers')
  createVoucher(@Body() dto: CreateVoucherDto, @CurrentUser() user: JwtPayload) {
    return this.voucherService.create(dto, user.sub);
  }

  @Get('vouchers')
  findAllVouchers(@Query() query: QueryVoucherDto) {
    return this.voucherService.findAll(query);
  }

  @Get('vouchers/:id')
  findOneVoucher(@Param('id') id: string) {
    return this.voucherService.findOne(id);
  }

  @Post('vouchers/:id/post')
  postVoucher(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.voucherService.post(id, user.sub);
  }

  @Post('vouchers/:id/reverse')
  reverseVoucher(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.voucherService.reverse(id, user.sub);
  }

  @Delete('vouchers/:id')
  removeVoucher(@Param('id') id: string) {
    return this.voucherService.remove(id);
  }

  @Get('reports/subject-balance')
  getSubjectBalance(
    @Query('fiscalYear') fiscalYear: number,
    @Query('periodNumber') periodNumber?: number,
    @Query('accountSubjectId') accountSubjectId?: string,
  ) {
    return this.voucherService.getSubjectBalance(fiscalYear, periodNumber, accountSubjectId);
  }

  // ── 凭证生成规则 ──
  @Post('voucher-generation-rules')
  createRule(@Body() dto: CreateVoucherRuleDto) {
    return this.generationService.generateFromReimbursement('');
  }

  // ── 自动生成 ──
  @Post('vouchers/generate-from-reimbursement/:id')
  generateFromReimbursement(@Param('id') id: string) {
    return this.generationService.generateFromReimbursement(id);
  }

  @Post('vouchers/generate-from-payment/:id')
  generateFromPayment(@Param('id') id: string) {
    return this.generationService.generateFromPayment(id);
  }
}
