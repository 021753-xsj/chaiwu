import { Type } from 'class-transformer';
import { IsString, IsOptional, IsNumber, IsArray, IsInt, ValidateNested, Min } from 'class-validator';

class BudgetItemDto {
  @IsString()
  expenseType: string;

  @IsNumber()
  @Min(0)
  budgetAmount: number;
}

export class CreateBudgetDto {
  @IsInt()
  fiscalYear: number;

  @IsString()
  name: string;

  @IsString()
  departmentId: string;

  @IsOptional()
  @IsString()
  projectId?: string;

  @IsOptional()
  @IsString()
  costCenterId?: string;

  @IsOptional()
  @IsString()
  currencyCode?: string;

  @IsOptional()
  @IsString()
  remark?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => BudgetItemDto)
  items: BudgetItemDto[];
}
