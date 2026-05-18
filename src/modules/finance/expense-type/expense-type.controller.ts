import { Controller, Get, Post, Body, Param, Put, Delete } from '@nestjs/common';
import { ExpenseTypeService } from './expense-type.service';
import { CreateExpenseTypeDto } from './dto/create-expense-type.dto';

@Controller('finance/expense-types')
export class ExpenseTypeController {
  constructor(private readonly expenseTypeService: ExpenseTypeService) {}

  @Post()
  create(@Body() dto: CreateExpenseTypeDto) {
    return this.expenseTypeService.create(dto);
  }

  @Get()
  findAll() {
    return this.expenseTypeService.findAll();
  }

  @Get('tree')
  findTree() {
    return this.expenseTypeService.findTree();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.expenseTypeService.findOne(id);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() dto: Partial<CreateExpenseTypeDto>) {
    return this.expenseTypeService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.expenseTypeService.remove(id);
  }
}
