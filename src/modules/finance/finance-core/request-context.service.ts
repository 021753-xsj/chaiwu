import { Injectable } from '@nestjs/common';
import { AsyncLocalStorage } from 'async_hooks';

export interface RequestUser {
  userId: string;
  username: string;
  departmentId?: string;
  realName?: string;
}

@Injectable()
export class RequestContextService {
  private readonly als = new AsyncLocalStorage<RequestUser>();

  run(user: RequestUser, callback: () => void) {
    this.als.run(user, callback);
  }

  getCurrentUser(): RequestUser | undefined {
    return this.als.getStore();
  }

  getUserId(): string | undefined {
    return this.als.getStore()?.userId;
  }
}
