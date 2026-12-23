// Sample reasons and comments are stored in one language; in the demo they are answered in the language on screen.
import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import type { Request } from 'express';
import { map, type Observable } from 'rxjs';
import { localeOf } from '../common/request-details.js';
import { isDemoRequest } from '../tenancy/request-context.js';
import { inLanguage } from './demo-text.js';

@Injectable()
export class DemoLanguageInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (!isDemoRequest()) return next.handle();
    const locale = localeOf(context.switchToHttp().getRequest<Request>(), undefined);
    return next.handle().pipe(map((answer) => inLanguage(answer, locale)));
  }
}
