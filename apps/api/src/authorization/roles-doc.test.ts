// docs/ROLES.md has one row per permission, and its yes marks are the real defaults.
import { readFileSync } from 'node:fs';
import { DEFAULT_ROLE_PERMISSIONS, PERMISSION_KEYS } from '@hrflow/shared';
import { expect, it } from 'vitest';

const ROW = /^\| `([a-z]+\.[a-z]+)`\s*\|[^|]+\|([^|]*)\|([^|]*)\|([^|]*)\|$/gm;

it('docs/ROLES.md lists every permission with its default roles', () => {
  const page = readFileSync(new URL('../../../../docs/ROLES.md', import.meta.url), 'utf8');
  const documented = [...page.matchAll(ROW)].map(([, key, ...marks]) => [
    key,
    marks.map((mark) => mark.trim() === 'yes'),
  ]);
  const holds = (role: keyof typeof DEFAULT_ROLE_PERMISSIONS, key: string) =>
    (DEFAULT_ROLE_PERMISSIONS[role] as readonly string[]).includes(key);
  expect(documented).toEqual(
    PERMISSION_KEYS.map((key) => [
      key,
      [holds('employee', key), holds('manager', key), holds('admin', key)],
    ]),
  );
});
