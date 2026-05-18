import { Controller, Get, Post, Body, Param, Put, Delete, Query } from '@nestjs/common';
import { InvoiceService } from './invoice.service';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { UpdateInvoiceDto } from './dto/update-invoice.dto';
import { QueryInvoiceDto } from './dto/query-invoice.dto';
import { WriteOffInvoiceDto } from './dto/write-off-invoice.dto';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../../common/decorators/current-user.decorator';

@Controller('finance/invoices')
export class InvoiceController {
  constructor(private readonly invoiceService: InvoiceService) {}

  @Post()
  create(@Body() dto: CreateInvoiceDto, @CurrentUser() user: JwtPayload) {
    return this.invoiceService.create(dto, user.sub);
  }

  @Get()
  findAll(@Query() query: QueryInvoiceDto) {
    return this.invoiceService.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.invoiceService.findOne(id);
  }

  @Put(':id')
  update(@Param('id') id: string, @Body() dto: UpdateInvoiceDto) {
    return this.invoiceService.update(id, dto);
  }

  @Post(':id/void')
  void(@Param('id') id: string) {
    return this.invoiceService.void(id);
  }

  @Post(':id/write-off')
  writeOff(
    @Param('id') id: string,
    @Body() dto: WriteOffInvoiceDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.invoiceService.writeOff(id, dto, user.sub);
  }

  @Get(':id/remaining')
  getRemaining(@Param('id') id: string) {
    return this.invoiceService.getRemainingAmount(id);
  }

  @Put(':id/verify-status')
  updateVerifyStatus(
    @Param('id') id: string,
    @Body() dto: { status: string; result?: string },
  ) {
    return this.invoiceService.updateVerifyStatus(id, dto.status, dto.result);
  }
}
