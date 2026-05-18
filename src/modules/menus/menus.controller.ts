import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
} from '@nestjs/common';
import { MenusService } from './menus.service';
import { CreateMenuDto } from './dto/create-menu.dto';
import { UpdateMenuDto } from './dto/update-menu.dto';
import { Permissions } from '../../common/decorators/permissions.decorator';

@Controller('menus')
export class MenusController {
  constructor(private readonly menusService: MenusService) {}

  @Post()
  @Permissions('menu:create')
  create(@Body() dto: CreateMenuDto) {
    return this.menusService.create(dto);
  }

  @Get('tree')
  @Permissions('menu:query')
  findTree() {
    return this.menusService.findTree();
  }

  @Get(':id')
  @Permissions('menu:query')
  findOne(@Param('id') id: string) {
    return this.menusService.findOne(id);
  }

  @Patch(':id')
  @Permissions('menu:update')
  update(@Param('id') id: string, @Body() dto: UpdateMenuDto) {
    return this.menusService.update(id, dto);
  }

  @Delete(':id')
  @Permissions('menu:delete')
  remove(@Param('id') id: string) {
    return this.menusService.remove(id);
  }

  @Get('role/:roleId')
  @Permissions('menu:query')
  findByRoleId(@Param('roleId') roleId: string) {
    return this.menusService.findByRoleId(roleId);
  }
}
