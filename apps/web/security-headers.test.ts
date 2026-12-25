import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy, DEFAULT_TILE_ORIGIN, securityHeaders } from './security-headers';

const NGINX_HEADERS = resolve(__dirname, '../../docker/web/security-headers.inc.template');
const vercel = JSON.parse(readFileSync(resolve(__dirname, '../../vercel.json'), 'utf8')) as {
  rewrites: { source: string; destination: string }[];
  headers: { source: string; headers: { key: string; value: string }[] }[];
};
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

  it('are all in vercel.json too, on every page and file but not on the API', () => {
    const everywhere = vercel.headers.filter(({ headers }) =>
      headers.some(({ key }) => key === 'Content-Security-Policy'),
    );
    expect(everywhere).toHaveLength(1);
    const [rule] = everywhere;
    const sent = Object.fromEntries(rule?.headers.map(({ key, value }) => [key, value]) ?? []);
    const nginx = readFileSync(NGINX_HEADERS, 'utf8').replace(
      '${MAP_TILE_ORIGIN}',
      DEFAULT_TILE_ORIGIN,
    );
    expect(sent).toEqual(
      Object.fromEntries([...nginx.matchAll(HEADER_LINE)].map(([, name, value]) => [name, value])),
    );
    const pattern = new RegExp(`^${rule?.source ?? ''}$`);
    for (const path of ['/', '/login', '/index.html', '/assets/index-1.js', '/requests/1/edit'])
      expect(path).toMatch(pattern);
    expect('/api/health').not.toMatch(pattern);
  });

  it('vercel.json sends /api to the API and unknown pages, but no missing file, to the app', () => {
    const [api, page] = vercel.rewrites;
    expect(api?.source).toBe('/api/:path*');
    expect(api?.destination).toMatch(/^https:\/\/[\w-]+\.onrender\.com\/api\/:path\*$/);
    expect(page?.destination).toBe('/index.html');
    const pattern = new RegExp(`^${page?.source ?? ''}$`);
    for (const path of ['/', '/login', '/admin/payroll/1']) expect(path).toMatch(pattern);
    for (const path of ['/api/demo', '/assets/gone.js']) expect(path).not.toMatch(pattern);
  });

  it('never allow inline or evaluated scripts', () => {
    const scripts = contentSecurityPolicy('https://tiles.example')
      .split('; ')
      .find((directive) => directive.startsWith('script-src'));
    expect(scripts).toBe("script-src 'self'");
  });
});
