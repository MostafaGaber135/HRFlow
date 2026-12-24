// The passwords everybody can read in this repository open nothing on a deployed server.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Environment } from '../config/environment.js';
import { PasswordHasher } from './password-hasher.js';
import { PUBLISHED_PASSWORDS } from './published-passwords.js';

const ROOT = new URL('../../../../', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, ROOT), 'utf8');
const hasherIn = (NODE_ENV: Environment['NODE_ENV']) =>
  new PasswordHasher({ NODE_ENV } as Environment);

describe('PasswordHasher', () => {
  it('refuses every published password in production, and only there', async () => {
    for (const password of PUBLISHED_PASSWORDS) {
      const stored = await hasherIn('test').hash(password);
      expect(await hasherIn('test').verifyOrBurn(stored, password)).toBe(true);
      expect(await hasherIn('production').verifyOrBurn(stored, password)).toBe(false);
    }
  });

  it('accepts any other password in production', async () => {
    const hasher = hasherIn('production');
    const stored = await hasher.hash('Somebody-s 0wn');
    expect(await hasher.verifyOrBurn(stored, 'Somebody-s 0wn')).toBe(true);
    expect(await hasher.verifyOrBurn(stored, 'Somebody-s 0wm')).toBe(false);
  });

  it('knows every password the sample settings, CI and the API tests write down', () => {
    const tests = readdirSync(new URL('apps/api/test', ROOT), { recursive: true })
      .map(String)
      .filter((name) => name.endsWith('.ts'))
      .map((name) => read(`apps/api/test/${name.replaceAll('\\', '/')}`));
    const seeds = [read('.env.example'), read('.github/workflows/ci.yml')].flatMap((text) =>
      [...text.matchAll(/^\s*SEED_DEFAULT_PASSWORD\s*[=:]\s*(\S+)/gm)].map(([, value]) => value),
    );
    const written = tests.flatMap((text) => text.match(/[\w-]+-passw0rd\b/g) ?? []);
    expect(seeds).toHaveLength(2);
    expect(written.length).toBeGreaterThan(0);
    for (const password of [...seeds, ...written])
      expect(PUBLISHED_PASSWORDS.has(password ?? ''), password).toBe(true);
  });
});
