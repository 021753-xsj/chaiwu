import { IsString, IsNumber, IsOptional, IsDateString, Min, IsEnum } from 'class-validator';
import { PaymentMethod } from '@prisma/client';

export class CreatePaymentDto {
  @IsString()
  sourceType: string;

  @IsString()
  sourceId: string;

  @IsString()
  payeeName: string;

  @IsOptional()
  @IsString()
  payeeAccountNo?: string;

  @IsOptional()
  @IsString()
  payeeBank?: string;

  @IsNumber()
  @Min(0)
  amount: number;

  @IsOptional()
  @IsString()
  currencyCode?: string;

  @IsString()
  bankAccountId: string;

  @IsOptional()
  @IsString()
  paymentMethod?: string;

  @IsOptional()
  @IsString()
  purpose?: string;

  @IsOptional()
  @IsDateString()
  plannedDate?: string;

  @IsOptional()
  @IsString()
  remark?: string;
}
