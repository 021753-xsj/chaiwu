import { Controller, Get, Post, Body, Param, Put, Delete, Query } from '@nestjs/common';
import { BudgetService } from './budget.service';
import { BudgetControlService } from './budget-control.service';
import { CreateBudgetDto } from './dto/create-budget.dto';
import { UpdateBudgetDto } from './dto/update-budget.dto';
import { QueryBudgetDto } from './dto/query-budget.dto';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../../common/decorators/current-user.decorator';
import { BudgetSourceType } from '@prisma/client';

@Controller('finance/budgets')
export class BudgetController {
  constructor(
    private readonly budgetService: BudgetService,
    private readonly budgetControl: BudgetControlService,
  ) {}

  @Post()
  create(@Body() dto: CreateBudgetDto, @CurrentUser() user: JwtPayload) {
    return this.budgetService.create(dto, user.sub);
  }

  @Get()
  findAll(@Query() query: QueryBudgetDto) {
    return this.budgetService.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.budgetService.findOne(id);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() dto: UpdateBudgetDto) {
    return this.budgetService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.budgetService.remove(id);
  }

  @Post(':id/submit')
  submit(@Param('id') id: string) {
    return this.budgetService.submit(id);
  }

  @Post(':id/approve')
  approve(@Param('id') id: string) {
    return this.budgetService.approve(id);
  }

  @Post(':id/close')
  close(@Param('id') id: string) {
    return this.budgetService.close(id);
  }

  @Get(':id/report')
  getReport(@Param('id') id: string) {
    return this.budgetService.findOne(id);
  }

  @Get('report/summary')
  getSummary(
    @Query('departmentId') departmentId?: string,
    @Query('fiscalYear') fiscalYear?: number,
  ) {
    return this.budgetService.getBudgetReport(departmentId, fiscalYear);
  }

  @Post('check-available')
  checkAvailable(@Body() dto: { budgetItemId: string; amount: number }) {
    return this.budgetControl.checkAvailable(dto.budgetItemId, dto.amount);
  }
}
