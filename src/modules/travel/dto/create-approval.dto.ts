import { IsString, IsEnum, IsOptional } from 'class-validator';
import { ApprovalStatus } from '@prisma/client';

export class CreateTravelApprovalDto {
  @IsString()
  applicationId: string;

  @IsEnum(ApprovalStatus)
  status: ApprovalStatus;

  @IsOptional()
  @IsString()
  comment?: string;
}
