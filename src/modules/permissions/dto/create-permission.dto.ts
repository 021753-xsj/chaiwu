import { IsString, IsOptional, IsInt } from 'class-validator';

export class CreatePermissionDto {
  @IsString()
  name: string;

  @IsString()
  code: string;

  @IsOptional()
  @IsString()
  parentId?: string;

  @IsOptional()
  @IsString()
  method?: string;

  @IsOptional()
  @IsString()
  path?: string;

  @IsOptional()
  @IsInt()
  type?: number; // 1:模块 2:分类 3:具体权限

  @IsOptional()
  @IsInt()
  sort?: number;

  @IsOptional()
  @IsString()
  remark?: string;
}
