import { Controller, Get, Post, Body, Param, Query } from '@nestjs/common';
import { ApprovalService } from './approval.service';
import { ApprovalWorkflowService } from './approval-workflow.service';
import { WorkflowEngineService } from './engines/workflow-engine.service';
import { CreateWorkflowDto } from './dto/create-workflow.dto';
import { ApproveActionDto, RejectActionDto } from './dto/approve-action.dto';
import { QueryApprovalRequestDto } from './dto/query-request.dto';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../../common/decorators/current-user.decorator';

@Controller('finance')
export class ApprovalController {
  constructor(
    private readonly approvalService: ApprovalService,
    private readonly workflowService: ApprovalWorkflowService,
    private readonly engine: WorkflowEngineService,
  ) {}

  // ── 工作流定义管理 ──

  @Post('approval-workflows')
  createWorkflow(@Body() dto: CreateWorkflowDto) {
    return this.workflowService.create(dto);
  }

  @Get('approval-workflows')
  findAllWorkflows() {
    return this.workflowService.findAll();
  }

  @Get('approval-workflows/:id')
  findWorkflow(@Param('id') id: string) {
    return this.workflowService.findOne(id);
  }

  // ── 审批请求 ──

  @Get('approval-requests/pending')
  getPendingApprovals(
    @CurrentUser() user: JwtPayload,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
  ) {
    return this.approvalService.getPendingApprovals(user.sub, page, pageSize);
  }

  @Get('approval-requests/my-history')
  getMyHistory(
    @CurrentUser() user: JwtPayload,
    @Query() query: QueryApprovalRequestDto,
  ) {
    return this.approvalService.getMyHistory(user.sub, query);
  }

  @Get('approval-requests/:id')
  getRequestDetail(@Param('id') id: string) {
    return this.approvalService.getRequestDetail(id);
  }

  @Post('approval-requests/:id/approve')
  approve(
    @Param('id') id: string,
    @Body() dto: ApproveActionDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.engine.approve(id, user.sub, dto.comment);
  }

  @Post('approval-requests/:id/reject')
  reject(
    @Param('id') id: string,
    @Body() dto: RejectActionDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.engine.reject(id, user.sub, dto.comment);
  }

  @Get('approval-requests/stats')
  getStats(@CurrentUser() user: JwtPayload) {
    return this.approvalService.getStats(user.sub);
  }
}
