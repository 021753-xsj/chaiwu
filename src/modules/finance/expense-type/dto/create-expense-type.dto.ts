import { IsString, IsOptional, IsBoolean, IsInt } from 'class-validator';

export class CreateExpenseTypeDto {
  @IsString()
  code: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  parentId?: string;

  @IsOptional()
  @IsBoolean()
  hasInvoice?: boolean;

  @IsOptional()
  @IsString()
  budgetCategory?: string;

  @IsOptional()
  @IsInt()
  status?: number;

  @IsOptional()
  @IsInt()
  sort?: number;
}
