import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../constants';

/**
 * 角色守卫
 * 配合 @Roles() 装饰器使用，校验当前用户是否拥有指定角色
 * 如果未使用 @Roles() 装饰器，则放行
 * 超级管理员（admin角色）自动拥有所有角色权限
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const { user } = context.switchToHttp().getRequest();

    if (!user) {
      throw new ForbiddenException('需要登录');
    }

    // 超级管理员拥有所有角色权限
    if (user.roles?.includes('admin')) {
      return true;
    }

    const hasRole = requiredRoles.some((role) => user.roles?.includes(role));

    if (!hasRole) {
      throw new ForbiddenException('角色权限不足');
    }

    return true;
  }
}
