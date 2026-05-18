import { IsString, IsOptional, IsBoolean, IsArray, ValidateNested, IsInt } from 'class-validator';
import { Type } from 'class-transformer';

class NodeConfigDto {
  @IsOptional()
  @IsString()
  type?: string;

  @IsOptional()
  @IsString()
  assigneeType?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  assigneeIds?: string[];

  @IsOptional()
  @IsString()
  roleCode?: string;

  @IsOptional()
  @IsInt()
  timeoutHours?: number;
}

export class CreateWorkflowNodeDto {
  @IsOptional()
  @IsString()
  id?: string;

  @IsOptional()
  @IsString()
  parentNodeId?: string;

  @IsString()
  nodeType: string;

  @IsString()
  nodeName: string;

  @IsInt()
  sortOrder: number;

  @IsOptional()
  config?: Record<string, any>;
}

export class CreateWorkflowDto {
  @IsString()
  name: string;

  @IsString()
  code: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsString()
  triggerType: string;

  @IsOptional()
  triggerCondition?: Record<string, any>;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateWorkflowNodeDto)
  nodes?: CreateWorkflowNodeDto[];
}
