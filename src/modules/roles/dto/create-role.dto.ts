import { IsString, IsOptional, IsInt, IsArray } from 'class-validator';

export class CreateRoleDto {
  @IsString()
  name: string;

  @IsString()
  label: string;

  @IsOptional()
  @IsInt()
  status?: number;

  @IsOptional()
  @IsInt()
  sort?: number;

  @IsOptional()
  @IsString()
  remark?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  menuIds?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  permissionIds?: string[];
}
