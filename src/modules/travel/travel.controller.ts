import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
} from '@nestjs/common';
import { TravelService } from './travel.service';
import { CreateTravelApplicationDto } from './dto/create-travel.dto';
import { UpdateTravelApplicationDto } from './dto/update-travel.dto';
import { QueryTravelApplicationDto } from './dto/query-travel.dto';
import { CreateTravelApprovalDto } from './dto/create-approval.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { Public } from '../../common/decorators/public.decorator';

@Controller('travel')
export class TravelController {
  constructor(private readonly travelService: TravelService) {}

  // ==================== 申请单 CRUD ====================

  @Post('applications')
  create(
    @Body() dto: CreateTravelApplicationDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.travelService.create(dto, userId);
  }

  @Get('applications')
  findAll(@Query() query: QueryTravelApplicationDto) {
    return this.travelService.findAll(query);
  }

  @Get('applications/stats')
  getStats(@CurrentUser('sub') userId?: string) {
    return this.travelService.getStats(userId);
  }

  @Get('applications/:id')
  findOne(@Param('id') id: string) {
    return this.travelService.findOne(id);
  }

  @Patch('applications/:id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateTravelApplicationDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.travelService.update(id, dto, userId);
  }

  @Delete('applications/:id')
  remove(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
  ) {
    return this.travelService.remove(id, userId);
  }

  // ==================== 状态流转 ====================

  @Post('applications/:id/submit')
  submit(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
  ) {
    return this.travelService.submit(id, userId);
  }

  @Post('applications/:id/cancel')
  cancel(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
  ) {
    return this.travelService.cancel(id, userId);
  }

  // ==================== 审批 ====================

  @Post('approvals')
  createApproval(
    @Body() dto: CreateTravelApprovalDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.travelService.createApproval(dto, userId);
  }

  @Get('applications/:id/approvals')
  getApprovals(@Param('id') id: string) {
    return this.travelService.getApprovals(id);
  }

  // ==================== 预算 ====================

  @Get('applications/:id/budgets')
  getBudgets(@Param('id') id: string) {
    return this.travelService.getBudgets(id);
  }

  @Patch('budgets/:budgetId')
  updateBudget(
    @Param('budgetId') budgetId: string,
    @Body('actualAmount') actualAmount?: number,
    @Body('description') description?: string,
  ) {
    return this.travelService.updateBudget(budgetId, { actualAmount, description });
  }

  @Delete('budgets/:budgetId')
  removeBudget(@Param('budgetId') budgetId: string) {
    return this.travelService.removeBudget(budgetId);
  }
}
