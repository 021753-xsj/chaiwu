import { IsArray, IsString } from 'class-validator';

export class AssignMenuDto {
  @IsArray()
  @IsString({ each: true })
  menuIds: string[];
}

export class AssignPermissionDto {
  @IsArray()
  @IsString({ each: true })
  permissionIds: string[];
}
