import { IsString, IsOptional, IsEnum } from 'class-validator';

export class ApproveActionDto {
  @IsString()
  requestId: string;

  @IsOptional()
  @IsString()
  comment?: string;
}

export class RejectActionDto {
  @IsString()
  requestId: string;

  @IsOptional()
  @IsString()
  comment?: string;
}

export class DelegateActionDto {
  @IsString()
  requestId: string;

  @IsString()
  delegateToUserId: string;

  @IsOptional()
  @IsString()
  comment?: string;
}
