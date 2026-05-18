import { IsString, MinLength, IsOptional } from 'class-validator';

export class LoginDto {
  @IsString()
  @MinLength(2)
  username: string;

  @IsString()
  @MinLength(4)
  password: string;
}

export class RefreshTokenDto {
  @IsString()
  refreshToken: string;
}

export class LoginResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: {
    id: string;
    username: string;
    realName: string;
    roles: string[];
    permissions: string[];
  };
}
