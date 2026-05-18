import { PartialType } from '@nestjs/mapped-types';
import { CreateTravelApplicationDto } from './create-travel.dto';
import {
  IsArray,
  IsOptional,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { CreateTravelBudgetDto } from './create-travel.dto';

export class UpdateTravelApplicationDto extends PartialType(CreateTravelApplicationDto) {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTravelBudgetDto)
  budgets?: CreateTravelBudgetDto[];
}
