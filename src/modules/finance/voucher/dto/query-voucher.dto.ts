import { IsOptional, IsString, IsInt, IsDateString } from 'class-validator';
import { Type } from 'class-transformer';

export class QueryVoucherDto {
  @IsOptional()
  @IsString()
  status?: string;

  @IsOptional()
  @IsString()
  voucherType?: string;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  fiscalYear?: number;

  @IsOptional()
  @IsInt()
  @Type(() => Number)
  periodNumber?: number;

  @IsOptional()
  @IsString()
  keyword?: string;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  pageSize?: number = 10;
}
