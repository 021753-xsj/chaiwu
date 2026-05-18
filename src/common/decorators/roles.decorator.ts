import { SetMetadata } from '@nestjs/common';
import { ROLES_KEY } from '../constants';

/**
 * 角色守卫装饰器
 * 用法: @Roles('admin') 或 @Roles('admin', 'finance_manager')
 * 用户拥有任一指定角色即可访问
 */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
