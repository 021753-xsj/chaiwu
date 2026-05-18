import { Controller, Get, Post, Body, Param, Put, Delete, Query, Inject, forwardRef } from '@nestjs/common';
import { ReimbursementService } from './reimbursement.service';
import { WorkflowEngineService } from '../approval/engines/workflow-engine.service';
import { CreateReimbursementDto } from './dto/create-reimbursement.dto';
import { UpdateReimbursementDto } from './dto/update-reimbursement.dto';
import { QueryReimbursementDto } from './dto/query-reimbursement.dto';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../../common/decorators/current-user.decorator';

@Controller('finance/reimbursements')
export class ReimbursementController {
  constructor(
    private readonly reimbursementService: ReimbursementService,
    @Inject(forwardRef(() => WorkflowEngineService))
    private readonly workflowEngine: WorkflowEngineService,
  ) {}

  @Post()
  create(@Body() dto: CreateReimbursementDto, @CurrentUser() user: JwtPayload) {
    return this.reimbursementService.create(dto, user.sub);
  }

  @Get()
  findAll(
    @Query() query: QueryReimbursementDto,
    @CurrentUser() user: JwtPayload,
  ) {
    const isAdmin = user.roles?.includes('admin');
    return this.reimbursementService.findAll(query, isAdmin ? undefined : user.sub);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.reimbursementService.findOne(id);
  }

  @Put(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateReimbursementDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.reimbursementService.update(id, dto, user.sub);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.reimbursementService.remove(id, user.sub);
  }

  @Post(':id/submit')
  async submit(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    const reimbursement = await this.reimbursementService.submit(id, user.sub);

    // 触发审批工作流
    try {
      await this.workflowEngine.startWorkflow({
        sourceType: 'REIMBURSEMENT',
        sourceId: reimbursement.id,
        sourceNo: reimbursement.requestNo,
        title: reimbursement.title,
        applicantId: user.sub,
        departmentId: reimbursement.departmentId,
        totalAmount: Number(reimbursement.totalAmount),
        currencyCode: reimbursement.currencyCode,
      });
    } catch {
      // 审批流程启动失败不影响报销提交
    }

    return reimbursement;
  }

  @Post(':id/cancel')
  cancel(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.reimbursementService.cancel(id, user.sub);
  }
}
