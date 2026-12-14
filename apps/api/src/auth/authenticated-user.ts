// The caller of an authenticated request, as verified by AccessTokenGuard.
// Read it in controllers with @CurrentUser() user: AuthenticatedUser.
import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { PermissionKey } from '@hrflow/shared';
import type { Request } from 'express';
import { ApiException } from '../common/api-exception.js';

export interface AuthenticatedUser {
  id: string;
  companyId: string;
  roleKey: string;
  /** Read from the database on every request, so a revoked permission stops working immediately. */
  permissions: ReadonlySet<PermissionKey>;
}

export type AuthenticatedRequest = Request & { user?: AuthenticatedUser };

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser => {
    const user = context.switchToHttp().getRequest<AuthenticatedRequest>().user;
    if (!user) throw new ApiException('UNAUTHENTICATED');
    return user;
  },
);
