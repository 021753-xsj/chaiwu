import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
} from '@nestjs/common';
import { RolesService } from './roles.service';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { AssignMenuDto, AssignPermissionDto } from './dto/assign-permission.dto';
import { Permissions } from '../../common/decorators/permissions.decorator';

@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Post()
  @Permissions('role:create')
  create(@Body() dto: CreateRoleDto) {
    return this.rolesService.create(dto);
  }

  @Get()
  @Permissions('role:query')
  findAll() {
    return this.rolesService.findAll();
  }

  @Get(':id')
  @Permissions('role:query')
  findOne(@Param('id') id: string) {
    return this.rolesService.findOne(id);
  }

  @Patch(':id')
  @Permissions('role:update')
  update(@Param('id') id: string, @Body() dto: UpdateRoleDto) {
    return this.rolesService.update(id, dto);
  }

  @Delete(':id')
  @Permissions('role:delete')
  remove(@Param('id') id: string) {
    return this.rolesService.remove(id);
  }

  @Patch(':id/menus')
  @Permissions('role:update')
  assignMenus(@Param('id') id: string, @Body() dto: AssignMenuDto) {
    return this.rolesService.assignMenus(id, dto.menuIds);
  }

  @Patch(':id/permissions')
  @Permissions('role:update')
  assignPermissions(@Param('id') id: string, @Body() dto: AssignPermissionDto) {
    return this.rolesService.assignPermissions(id, dto.permissionIds);
  }
}
