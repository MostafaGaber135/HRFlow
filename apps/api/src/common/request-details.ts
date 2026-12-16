// Small facts about a request: the caller's address, browser and language. The language comes from the page that
// sent the request, else from Accept-Language; it is never guessed from the network address.
import { parseAcceptLanguage, resolveLocale, type Locale } from '@hrflow/shared';
import type { Request } from 'express';

const USER_AGENT_MAX_LENGTH = 255;

export function clientIpOf(request: Request): string {
  return request.ip ?? 'unknown';
}

export function deviceOf(request: Request): string | null {
  return request.headers['user-agent']?.slice(0, USER_AGENT_MAX_LENGTH) ?? null;
}

export function localeOf(request: Request, onScreen: Locale | undefined): Locale {
  return resolveLocale({
    device: onScreen,
    browser: parseAcceptLanguage(request.headers['accept-language']),
  });
}
