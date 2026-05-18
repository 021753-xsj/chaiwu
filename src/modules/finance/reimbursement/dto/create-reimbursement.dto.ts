import { Type } from 'class-transformer';
import { IsString, IsOptional, IsNumber, IsArray, IsBoolean, ValidateNested, IsDateString, Min } from 'class-validator';

export class ReimbursementItemDto {
  @IsString()
  expenseType: string;

  @IsNumber()
  @Min(0)
  originalAmount: number;

  @IsOptional()
  @IsString()
  originalCurrency?: string;

  @IsOptional()
  @IsNumber()
  exchangeRate?: number;

  @IsDateString()
  receiptDate: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  invoiceId?: string;

  @IsOptional()
  @IsString()
  projectId?: string;

  @IsOptional()
  @IsNumber()
  quantity?: number;

  @IsOptional()
  @IsNumber()
  unitPrice?: number;

  @IsOptional()
  @IsBoolean()
  billable?: boolean;
}

export class ReimbursementAttachmentDto {
  @IsString()
  fileName: string;

  @IsString()
  fileUrl: string;

  @IsNumber()
  fileSize: number;

  @IsString()
  fileType: string;
}

export class CreateReimbursementDto {
  @IsString()
  title: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  costCenterId?: string;

  @IsOptional()
  @IsString()
  projectId?: string;

  @IsOptional()
  @IsString()
  currencyCode?: string;

  @IsOptional()
  @IsBoolean()
  urgent?: boolean;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReimbursementItemDto)
  items: ReimbursementItemDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReimbursementAttachmentDto)
  attachments?: ReimbursementAttachmentDto[];
}
