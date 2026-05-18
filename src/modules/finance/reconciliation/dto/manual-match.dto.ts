import { IsString, IsNumber, IsOptional } from 'class-validator';

export class ManualMatchDto {
  @IsString()
  sourceType: string;

  @IsString()
  sourceId: string;

  @IsString()
  bankStatementId: string;

  @IsOptional()
  @IsNumber()
  amountDifference?: number;

  @IsOptional()
  @IsString()
  remark?: string;
}
