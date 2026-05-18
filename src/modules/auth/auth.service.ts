import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { PrismaService } from '../../prisma/prisma.service';
import { LoginDto, LoginResponse } from './dto/auth.dto';

// 提取的角色-权限关联类型
interface RoleInclude {
  role: {
    name: string;
    permissions: { permission: { code: string } }[];
    menus?: { menuId: string; menu: any }[];
  };
}

interface UserWithRoles {
  id: string;
  username: string;
  realName: string;
  password: string;
  status: number;
  deletedAt: Date | null;
  [key: string]: any;
  roles: RoleInclude[];
}

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private configService: ConfigService,
  ) {}

  /** 从角色关联中提取角色名列表和去重权限码 */
  private extractRolesAndPermissions(user: UserWithRoles): { roles: string[]; permissions: string[] } {
    const roles = user.roles.map((ur) => ur.role.name);
    const permissionSet = new Set<string>();
    user.roles.forEach((ur) => {
      ur.role.permissions.forEach((rp) => {
        permissionSet.add(rp.permission.code);
      });
    });
    return { roles, permissions: Array.from(permissionSet) };
  }

  /** 加载用户及其角色权限关联 */
  private async loadUserWithPermissions(usernameOrId: string, isId = true): Promise<UserWithRoles | null> {
    const where = isId ? { id: usernameOrId } : { username: usernameOrId };
    return this.prisma.user.findUnique({
      where,
      include: {
        roles: {
          include: {
            role: {
              include: {
                permissions: {
                  include: { permission: true },
                },
              },
            },
          },
        },
      },
    }) as Promise<UserWithRoles | null>;
  }

  async login(dto: LoginDto): Promise<LoginResponse> {
    const user = await this.loadUserWithPermissions(dto.username, false);

    if (!user || user.status === 0 || user.deletedAt) {
      throw new UnauthorizedException('用户不存在或已停用');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('密码错误');
    }

    const { roles, permissions } = this.extractRolesAndPermissions(user);

    const payload = { sub: user.id, username: user.username, roles, permissions };
    const accessToken = this.jwtService.sign(payload);
    const refreshToken = await this.generateRefreshToken(user.id, payload);

    return {
      accessToken,
      refreshToken,
      expiresIn: 15 * 60,
      user: { id: user.id, username: user.username, realName: user.realName, roles, permissions },
    };
  }

  async refresh(refreshToken: string): Promise<LoginResponse> {
    const storedToken = await this.prisma.refreshToken.findUnique({
      where: { token: refreshToken },
      include: {
        user: {
          include: {
            roles: {
              include: {
                role: {
                  include: {
                    permissions: { include: { permission: true } },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!storedToken || storedToken.expiresAt < new Date()) {
      if (storedToken) {
        await this.prisma.refreshToken.delete({ where: { id: storedToken.id } });
      }
      throw new UnauthorizedException('刷新令牌已过期，请重新登录');
    }

    const { roles, permissions } = this.extractRolesAndPermissions(storedToken.user);
    const payload = { sub: storedToken.user.id, username: storedToken.user.username, roles, permissions };

    // 轮换 refresh token（删除旧令牌，生成新令牌）
    await this.prisma.refreshToken.delete({ where: { id: storedToken.id } });
    const newRefreshToken = await this.generateRefreshToken(storedToken.user.id, payload);
    const accessToken = this.jwtService.sign(payload);

    return {
      accessToken,
      refreshToken: newRefreshToken,
      expiresIn: 15 * 60,
      user: {
        id: storedToken.user.id,
        username: storedToken.user.username,
        realName: storedToken.user.realName,
        roles,
        permissions,
      },
    };
  }

  async logout(refreshToken: string): Promise<void> {
    await this.prisma.refreshToken.deleteMany({
      where: { token: refreshToken },
    });
  }

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        department: true,
        roles: {
          include: {
            role: {
              include: {
                menus: { include: { menu: { include: { children: true } } } },
                permissions: { include: { permission: true } },
              },
            },
          },
        },
      },
    });

    if (!user) throw new UnauthorizedException('用户不存在');

    const { roles, permissions } = this.extractRolesAndPermissions(user);

    // 多角色菜单去重
    const menuMap = new Map<string, any>();
    user.roles.forEach((ur) => {
      ur.role.menus?.forEach((rm) => {
        if (!menuMap.has(rm.menuId)) {
          menuMap.set(rm.menuId, rm.menu);
        }
      });
    });

    const { password, ...userWithoutPassword } = user;
    return {
      ...userWithoutPassword,
      roles,
      permissions,
      menus: Array.from(menuMap.values()),
    };
  }

  private async generateRefreshToken(userId: string, payload: any): Promise<string> {
    const token = uuidv4();
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await this.prisma.refreshToken.create({
      data: { token, userId, expiresAt },
    });

    return token;
  }
}
