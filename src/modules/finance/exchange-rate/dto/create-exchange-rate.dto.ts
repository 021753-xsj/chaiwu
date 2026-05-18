import { IsString, IsNumber, IsDateString, IsOptional } from 'class-validator';
import { Decimal } from '@prisma/client/runtime/library';

export class CreateExchangeRateDto {
  @IsString()
  fromCurrency: string;

  @IsString()
  toCurrency: string;

  @IsNumber()
  rate: number | Decimal;

  @IsDateString()
  effectiveDate: string;

  @IsOptional()
  @IsString()
  source?: string;
}
