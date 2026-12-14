// Every authenticated route states its authorization policy: @RequirePermissions('pp.roles') (all keys needed)
// or @AnyAuthenticated() (any signed-in user, e.g. their own profile). A route with neither is refused.
import { SetMetadata } from '@nestjs/common';
import type { PermissionKey } from '@hrflow/shared';

export const REQUIRED_PERMISSIONS = 'hrflow:required-permissions';
export const ANY_AUTHENTICATED = 'hrflow:any-authenticated';

export const RequirePermissions = (...keys: [PermissionKey, ...PermissionKey[]]) =>
  SetMetadata(REQUIRED_PERMISSIONS, keys);

export const AnyAuthenticated = () => SetMetadata(ANY_AUTHENTICATED, true);
