import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy, securityHeaders } from './security-headers';

const NGINX_HEADERS = resolve(__dirname, '../../docker/web/security-headers.inc.template');
const HEADER_LINE = /^add_header (\S+) "(.*)" always;$/gm;

describe('security headers', () => {
  it('are the same in the nginx image, which adds HSTS', () => {
    const nginx = new Map<string, string>();
    for (const [, name = '', value = ''] of readFileSync(NGINX_HEADERS, 'utf8').matchAll(
      HEADER_LINE,
    ))
      nginx.set(name, value);
    const hsts = nginx.get('Strict-Transport-Security');
    nginx.delete('Strict-Transport-Security');
    expect(Object.fromEntries(nginx)).toEqual(securityHeaders('${MAP_TILE_ORIGIN}'));
    expect(hsts).toContain('max-age=31536000');
  });

  it('never allow inline or evaluated scripts', () => {
    const scripts = contentSecurityPolicy('https://tiles.example')
      .split('; ')
      .find((directive) => directive.startsWith('script-src'));
    expect(scripts).toBe("script-src 'self'");
  });
});
