import { IsString, IsNumber, IsOptional, IsDateString, Min } from 'class-validator';

export class WriteOffInvoiceDto {
  @IsString()
  writeOffType: string; // DEDUCTION / REIMBURSEMENT / TRANSFER

  @IsNumber()
  @Min(0)
  writeOffAmount: number;

  @IsOptional()
  @IsDateString()
  writeOffDate?: string;

  @IsString()
  sourceType: string;

  @IsString()
  sourceId: string;
}
