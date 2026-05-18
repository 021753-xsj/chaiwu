import { IsString, IsNumber, IsOptional } from 'class-validator';

export class CreateAdjustmentDto {
  @IsString()
  matchId: string;

  @IsString()
  adjustmentType: string;

  @IsString()
  description: string;

  @IsNumber()
  amount: number;

  @IsOptional()
  @IsString()
  resolution?: string;
}
