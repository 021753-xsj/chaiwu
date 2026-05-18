import { IsString, IsOptional, IsInt } from 'class-validator';

export class CreateCostCenterDto {
  @IsString()
  code: string;

  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  parentId?: string;

  @IsString()
  departmentId: string;

  @IsString()
  managerId: string;

  @IsOptional()
  @IsInt()
  status?: number;
}
