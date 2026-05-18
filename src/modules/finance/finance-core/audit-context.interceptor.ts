import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { Observable } from 'rxjs';
import { RequestContextService } from './request-context.service';

@Injectable()
export class AuditContextInterceptor implements NestInterceptor {
  constructor(private readonly requestContextService: RequestContextService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    const user = request.user;

    if (user) {
      return new Observable((observer) => {
        this.requestContextService.run(
          {
            userId: user.sub,
            username: user.username,
            realName: user.realName,
          },
          () => {
            next.handle().subscribe({
              next: (data) => observer.next(data),
              error: (err) => observer.error(err),
              complete: () => observer.complete(),
            });
          },
        );
      });
    }

    return next.handle();
  }
}
