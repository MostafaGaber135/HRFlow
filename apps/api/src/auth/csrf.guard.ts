// CSRF defence for the auth endpoints. Every guarded request must come from an allowed Origin (when the
// browser sends one); cookie-authenticated ones (refresh, sign-out) must also echo the CSRF cookie in a header.
import {
  Inject,
  Injectable,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AUTH_COOKIE_NAMES, CSRF_HEADER_NAME } from '@hrflow/shared';
import type { Request } from 'express';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { ApiException } from '../common/api-exception.js';
import { readCookie } from './auth-cookies.js';
import { sameSecret } from './token-hash.js';

const DOUBLE_SUBMIT = Symbol('DOUBLE_SUBMIT');
/** Marks a handler that acts on the refresh cookie, so the CSRF header is required. */
export const RequireCsrfToken = () => SetMetadata(DOUBLE_SUBMIT, true);

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(ENVIRONMENT) private readonly environment: Environment,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const origin = request.headers.origin;
    if (origin !== undefined && !this.environment.CORS_ALLOWED_ORIGINS.includes(origin)) {
      throw new ApiException('CSRF_FAILED');
    }
    if (this.reflector.get<boolean | undefined>(DOUBLE_SUBMIT, context.getHandler())) {
      this.checkDoubleSubmit(request);
    }
    return true;
  }

  private checkDoubleSubmit(request: Request): void {
    const cookie = readCookie(request, AUTH_COOKIE_NAMES.csrfToken);
    const header = request.headers[CSRF_HEADER_NAME];
    if (!cookie || typeof header !== 'string' || !sameSecret(cookie, header)) {
      throw new ApiException('CSRF_FAILED');
    }
  }
}
