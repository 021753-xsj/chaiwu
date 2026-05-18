import { IsString, IsOptional, IsInt, IsBoolean } from 'class-validator';

export class CreateCurrencyDto {
  @IsString()
  code: string;

  @IsString()
  name: string;

  @IsString()
  symbol: string;

  @IsOptional()
  @IsInt()
  decimalPlaces?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsInt()
  sort?: number;
}
