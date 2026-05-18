import {
  IsString,
  IsOptional,
  IsInt,
  IsDateString,
  IsArray,
  ValidateNested,
  IsNumber,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateTravelBudgetDto {
  @IsString()
  category: string;

  @IsNumber()
  @Min(0)
  estimatedAmount: number;

  @IsOptional()
  @IsString()
  description?: string;
}

export class CreateTravelApplicationDto {
  @IsString()
  title: string;

  @IsString()
  destination: string;

  @IsDateString()
  departureDate: string;

  @IsDateString()
  returnDate: string;

  @IsInt()
  @Min(1)
  duration: number;

  @IsString()
  transportation: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTravelBudgetDto)
  budgets?: CreateTravelBudgetDto[];

  @IsOptional()
  @IsString()
  attachments?: string;
}
