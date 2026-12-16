// Every authenticated route states its authorization policy: @RequirePermissions('pp.roles') (all keys needed),
// @RequireAnyPermission('lv.team', 'lv.all') (one is enough) or @AnyAuthenticated() (any signed-in user, e.g. their own profile). A route with none is refused.
import { SetMetadata } from '@nestjs/common';
import type { PermissionKey } from '@hrflow/shared';

export const REQUIRED_PERMISSIONS = 'hrflow:required-permissions';
export const ANY_OF_PERMISSIONS = 'hrflow:any-of-permissions';
export const ANY_AUTHENTICATED = 'hrflow:any-authenticated';

export const RequirePermissions = (...keys: [PermissionKey, ...PermissionKey[]]) =>
  SetMetadata(REQUIRED_PERMISSIONS, keys);

export const RequireAnyPermission = (...keys: [PermissionKey, ...PermissionKey[]]) =>
  SetMetadata(ANY_OF_PERMISSIONS, keys);

export const AnyAuthenticated = () => SetMetadata(ANY_AUTHENTICATED, true);
