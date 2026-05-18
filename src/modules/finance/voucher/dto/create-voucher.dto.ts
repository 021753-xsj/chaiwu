import { Type } from 'class-transformer';
import { IsString, IsOptional, IsArray, IsDateString, ValidateNested, IsNumber, IsInt, Min, Max } from 'class-validator';
import { VoucherType } from '@prisma/client';

export class VoucherEntryDto {
  @IsString()
  accountSubjectId: string;

  @IsString()
  direction: string;    // DEBIT / CREDIT

  @IsNumber()
  @Min(0)
  amount: number;

  @IsOptional()
  @IsString()
  summary?: string;

  @IsOptional()
  @IsString()
  departmentId?: string;

  @IsOptional()
  @IsString()
  costCenterId?: string;

  @IsOptional()
  @IsInt()
  sort?: number;
}

export class CreateVoucherDto {
  @IsDateString()
  voucherDate: string;

  @IsInt()
  fiscalYear: number;

  @IsInt()
  @Min(1)
  @Max(12)
  periodNumber: number;

  @IsOptional()
  @IsString()
  voucherType?: string;

  @IsOptional()
  @IsString()
  sourceType?: string;

  @IsOptional()
  @IsString()
  sourceId?: string;

  @IsOptional()
  @IsString()
  sourceNo?: string;

  @IsString()
  summary: string;

  @IsOptional()
  @IsInt()
  attachmentCount?: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VoucherEntryDto)
  entries: VoucherEntryDto[];
}

export class CreateVoucherRuleDto {
  @IsString()
  name: string;

  @IsString()
  sourceType: string;

  @IsArray()
  mappingRules: Record<string, any>[];

  @IsOptional()
  isActive?: boolean;
}
