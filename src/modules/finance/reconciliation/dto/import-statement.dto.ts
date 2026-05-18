import { Type } from 'class-transformer';
import { IsString, IsNumber, IsArray, IsDateString, IsOptional, ValidateNested, Min } from 'class-validator';

export class BankStatementRowDto {
  @IsDateString()
  transactionDate: string;

  @IsOptional()
  @IsDateString()
  valueDate?: string;

  @IsNumber()
  amount: number;

  @IsNumber()
  balance: number;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  counterpartyName?: string;

  @IsOptional()
  @IsString()
  counterpartyAccount?: string;

  @IsOptional()
  @IsString()
  referenceNo?: string;
}

export class ImportStatementDto {
  @IsString()
  bankAccountId: string;

  @IsOptional()
  @IsString()
  fileName?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BankStatementRowDto)
  rows: BankStatementRowDto[];
}
