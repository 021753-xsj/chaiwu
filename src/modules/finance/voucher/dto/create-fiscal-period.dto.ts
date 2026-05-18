import { IsString, IsInt, IsDateString, IsOptional, IsArray, ValidateNested, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

class PeriodItem {
  @IsInt()
  @Min(1)
  @Max(12)
  periodNumber: number;

  @IsDateString()
  startDate: string;

  @IsDateString()
  endDate: string;
}

export class CreateFiscalPeriodDto {
  @IsInt()
  fiscalYear: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PeriodItem)
  periods: PeriodItem[];
}

export class ClosePeriodDto {
  @IsInt()
  fiscalYear: number;

  @IsInt()
  @Min(1)
  @Max(12)
  periodNumber: number;
}
