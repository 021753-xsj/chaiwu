import { Controller, Get, Post, Body, Param, Put, Delete } from '@nestjs/common';
import { CostCenterService } from './cost-center.service';
import { CreateCostCenterDto } from './dto/create-cost-center.dto';
import { UpdateCostCenterDto } from './dto/update-cost-center.dto';

@Controller('finance/cost-centers')
export class CostCenterController {
  constructor(private readonly costCenterService: CostCenterService) {}

  @Post()
  create(@Body() dto: CreateCostCenterDto) {
    return this.costCenterService.create(dto);
  }

  @Get()
  findAll() {
    return this.costCenterService.findAll();
  }

  @Get('tree')
  findTree() {
    return this.costCenterService.findTree();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.costCenterService.findOne(id);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() dto: UpdateCostCenterDto) {
    return this.costCenterService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.costCenterService.remove(id);
  }
}
