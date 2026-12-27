import { readFileSync } from 'node:fs';
import { matchesGlob, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contentSecurityPolicy, DEFAULT_TILE_ORIGIN, securityHeaders } from './security-headers';

const NGINX_HEADERS = resolve(__dirname, '../../docker/web/security-headers.inc.template');
const vercel = JSON.parse(readFileSync(resolve(__dirname, '../../vercel.json'), 'utf8')) as {
  git: { deploymentEnabled: Record<string, boolean> };
  crons: { path: string }[];
  rewrites: { source: string; destination: { service: string } }[];
  services: Record<
    'web' | 'api',
    {
      installCommand: string;
      buildCommand: string;
      rewrites?: { source: string; destination: string }[];
      headers: { source: string; headers: { key: string; value: string }[] }[];
      functions?: Record<string, { regions: string[]; includeFiles: string }>;
    }
  >;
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

  it('are all in vercel.json too, on every page and file of the web app', () => {
    const everywhere = vercel.services.web.headers.filter(({ headers }) =>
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
  });

  it('vercel.json sends /api to the API and unknown pages, but no missing file, to the app', () => {
    expect(vercel.rewrites).toEqual([
      { source: '/api/(.*)', destination: { service: 'api' } },
      { source: '/(.*)', destination: { service: 'web' } },
    ]);
    const [page] = vercel.services.web.rewrites ?? [];
    expect(page?.destination).toBe('/index.html');
    const pattern = new RegExp(`^${page?.source ?? ''}$`);
    for (const path of ['/', '/login', '/admin/payroll/1']) expect(path).toMatch(pattern);
    expect('/assets/gone.js').not.toMatch(pattern);
  });

  it('vercel.json builds no Dependabot branch and changes the database only through the guarded build', () => {
    expect(vercel.git.deploymentEnabled).toEqual({ 'dependabot/**': false });
    expect(vercel.services.api.buildCommand).toBe(
      'pnpm_config_verify_deps_before_run=false pnpm run build:vercel',
    );
    expect(JSON.stringify(vercel)).not.toMatch(/db:|migrate|seed/);
    expect(vercel.crons.map(({ path }) => path)).toEqual(['/api/demo/reset']);
  });

  it('vercel.json installs both services at the repository root, so they share one package store', () => {
    for (const { installCommand } of Object.values(vercel.services))
      expect(installCommand).toMatch(/(^| )pnpm -w install --frozen-lockfile /);
  });

  it('vercel.json takes the PDF fonts along, which its build does not find by itself', () => {
    const { includeFiles } = vercel.services.api.functions?.['src/main.ts'] ?? {};
    const code = readFileSync(resolve(__dirname, '../api/src/reports/pdf-text.ts'), 'utf8');
    const fonts = [...code.matchAll(/'(@fontsource\/[^']+\.woff)'/g)].map(([, file = '']) => file);
    expect(fonts).toHaveLength(4);
    for (const font of fonts)
      expect(matchesGlob(`apps/api/node_modules/${font}`, includeFiles ?? '')).toBe(true);
  });

  it('never allow inline or evaluated scripts', () => {
    const scripts = contentSecurityPolicy('https://tiles.example')
      .split('; ')
      .find((directive) => directive.startsWith('script-src'));
    expect(scripts).toBe("script-src 'self'");
  });
});
