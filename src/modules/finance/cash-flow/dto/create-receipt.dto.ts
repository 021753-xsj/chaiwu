import { IsString, IsNumber, IsOptional, IsDateString, Min } from 'class-validator';

export class CreateReceiptDto {
  @IsString()
  sourceType: string;

  @IsOptional()
  @IsString()
  sourceId?: string;

  @IsString()
  payerName: string;

  @IsNumber()
  @Min(0)
  amount: number;

  @IsOptional()
  @IsString()
  currencyCode?: string;

  @IsString()
  bankAccountId: string;

  @IsOptional()
  @IsDateString()
  receivedAt?: string;

  @IsOptional()
  @IsString()
  transactionNo?: string;

  @IsOptional()
  @IsString()
  remark?: string;
}
