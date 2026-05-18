import { IsString, IsOptional, IsInt } from 'class-validator';

export class CreateAccountSubjectDto {
  @IsString()
  code: string;           // 1001, 1002.01, 600101

  @IsString()
  name: string;

  @IsString()
  type: string;           // asset / liability / equity / income / expense

  @IsOptional()
  @IsString()
  parentId?: string;

  @IsOptional()
  @IsInt()
  level?: number;

  @IsOptional()
  @IsInt()
  status?: number;
}

export class UpdateAccountSubjectDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  type?: string;

  @IsOptional()
  @IsInt()
  status?: number;
}
