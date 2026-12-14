// Marks a route that needs no access token (health, sign-in, sign-up, refresh, sign-out).
// Every other route is protected by the global AccessTokenGuard by default.
import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = Symbol('IS_PUBLIC');
export const Public = () => SetMetadata(IS_PUBLIC, true);
