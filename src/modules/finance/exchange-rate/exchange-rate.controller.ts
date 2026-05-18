import { Controller, Get, Post, Body, Param, Delete, Query } from '@nestjs/common';
import { ExchangeRateService } from './exchange-rate.service';
import { CreateExchangeRateDto } from './dto/create-exchange-rate.dto';
import { QueryExchangeRateDto } from './dto/query-exchange-rate.dto';

@Controller('finance/exchange-rates')
export class ExchangeRateController {
  constructor(private readonly exchangeRateService: ExchangeRateService) {}

  @Post()
  create(@Body() dto: CreateExchangeRateDto) {
    return this.exchangeRateService.create(dto);
  }

  @Get()
  findAll(@Query() query: QueryExchangeRateDto) {
    return this.exchangeRateService.findAll(query);
  }

  @Get('rate')
  getRate(
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('date') date?: string,
  ) {
    return this.exchangeRateService.getRate(from, to, date ? new Date(date) : undefined);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.exchangeRateService.remove(id);
  }
}
