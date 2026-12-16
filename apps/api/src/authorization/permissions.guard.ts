// Global guard after AccessTokenGuard: enforces each route's policy on the server. Deny by default: a non-public
// route without an authorization policy decorator answers 403 and logs the missing policy.
import { Injectable, Logger, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { PermissionKey } from '@hrflow/shared';
import type { AuthenticatedRequest } from '../auth/authenticated-user.js';
import { IS_PUBLIC } from '../auth/public.decorator.js';
import { ApiException } from '../common/api-exception.js';
import {
  ANY_AUTHENTICATED,
  ANY_OF_PERMISSIONS,
  REQUIRED_PERMISSIONS,
} from './authorization-policy.js';

@Injectable()
export class PermissionsGuard implements CanActivate {
  private readonly logger = new Logger(PermissionsGuard.name);

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC, targets)) return true;
    const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;
    if (!user) throw new ApiException('UNAUTHENTICATED');
    const keysOf = (policy: string) =>
      this.reflector.getAllAndOverride<PermissionKey[] | undefined>(policy, targets);
    const all = keysOf(REQUIRED_PERMISSIONS);
    const any = keysOf(ANY_OF_PERMISSIONS);
    if (all ?? any) {
      const holds = (key: PermissionKey) => user.permissions.has(key);
      if ((all?.every(holds) ?? true) && (any?.some(holds) ?? true)) return true;
      throw new ApiException('FORBIDDEN');
    }
    if (this.reflector.getAllAndOverride<boolean | undefined>(ANY_AUTHENTICATED, targets))
      return true;
    this.logger.error(
      `No authorization policy on ${context.getClass().name}.${context.getHandler().name}`,
    );
    throw new ApiException('FORBIDDEN');
  }
}
