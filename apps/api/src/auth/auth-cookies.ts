// Sets and clears the two auth cookies: the httpOnly refresh token (only sent to /api/auth) and the
// readable CSRF token the web echoes in X-CSRF-Token. Both are Secure and SameSite=Strict. A third, the device id,
// outlives sign-out so a browser that signed in before is recognised; it holds nothing but a random id.
import { AUTH_COOKIE_NAMES } from '@hrflow/shared';
import type { CookieOptions, Request, Response } from 'express';
import type { IssuedRefreshToken } from './refresh-token.service.js';
import { newOpaqueToken } from './token-hash.js';

export const REFRESH_COOKIE_PATH = '/api/auth';
const BASE_OPTIONS: CookieOptions = { secure: true, sameSite: 'strict' };

function persistence(issued: IssuedRefreshToken): CookieOptions {
  return issued.persistent ? { expires: issued.expiresAt } : {};
}

export function setAuthCookies(response: Response, issued: IssuedRefreshToken): void {
  response.cookie(AUTH_COOKIE_NAMES.refreshToken, issued.token, {
    ...BASE_OPTIONS,
    ...persistence(issued),
    httpOnly: true,
    path: REFRESH_COOKIE_PATH,
  });
  response.cookie(AUTH_COOKIE_NAMES.csrfToken, newOpaqueToken(), {
    ...BASE_OPTIONS,
    ...persistence(issued),
    httpOnly: false,
    path: '/',
  });
}

/** Browsers keep a cookie at most 400 days; it is set again at every sign-in. */
const DEVICE_COOKIE_DAYS = 400;
const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;

export function setDeviceCookie(response: Response, token: string): void {
  response.cookie(AUTH_COOKIE_NAMES.device, token, {
    ...BASE_OPTIONS,
    httpOnly: true,
    path: REFRESH_COOKIE_PATH,
    expires: new Date(Date.now() + DEVICE_COOKIE_DAYS * DAY_MILLISECONDS),
  });
}

export function clearAuthCookies(response: Response): void {
  response.clearCookie(AUTH_COOKIE_NAMES.refreshToken, {
    ...BASE_OPTIONS,
    httpOnly: true,
    path: REFRESH_COOKIE_PATH,
  });
  response.clearCookie(AUTH_COOKIE_NAMES.csrfToken, { ...BASE_OPTIONS, path: '/' });
}

export function readCookie(request: Request, name: string): string | undefined {
  const value = (request.cookies as Record<string, unknown> | undefined)?.[name];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}
