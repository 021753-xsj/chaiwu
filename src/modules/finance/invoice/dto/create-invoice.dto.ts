import { Type } from 'class-transformer';
import { IsString, IsOptional, IsNumber, IsArray, IsDateString, ValidateNested, IsEnum, Min } from 'class-validator';
import { InvoiceType } from '@prisma/client';

class InvoiceItemDto {
  @IsString()
  itemName: string;

  @IsOptional()
  @IsString()
  specification?: string;

  @IsOptional()
  @IsString()
  unit?: string;

  @IsOptional()
  @IsNumber()
  quantity?: number;

  @IsOptional()
  @IsNumber()
  unitPrice?: number;

  @IsNumber()
  amount: number;

  @IsOptional()
  @IsNumber()
  taxRate?: number;

  @IsOptional()
  @IsNumber()
  taxAmount?: number;
}

export class CreateInvoiceDto {
  @IsString()
  invoiceNo: string;

  @IsOptional()
  @IsString()
  invoiceCode?: string;

  @IsString()
  invoiceType: string;

  @IsString()
  issuerName: string;

  @IsOptional()
  @IsString()
  issuerTaxId?: string;

  @IsOptional()
  @IsString()
  issuerAddress?: string;

  @IsOptional()
  @IsString()
  issuerBank?: string;

  @IsOptional()
  @IsString()
  issuerBankAccount?: string;

  @IsString()
  buyerName: string;

  @IsOptional()
  @IsString()
  buyerTaxId?: string;

  @IsDateString()
  issueDate: string;

  @IsNumber()
  amount: number;

  @IsOptional()
  @IsNumber()
  taxAmount?: number;

  @IsNumber()
  totalAmount: number;

  @IsOptional()
  @IsNumber()
  taxRate?: number;

  @IsOptional()
  @IsString()
  currencyCode?: string;

  @IsOptional()
  @IsNumber()
  originalAmount?: number;

  @IsOptional()
  @IsNumber()
  exchangeRate?: number;

  @IsOptional()
  @IsString()
  imageUrl?: string;

  @IsOptional()
  @IsString()
  remark?: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => InvoiceItemDto)
  items?: InvoiceItemDto[];
}
