import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PERMISSION_KEYS } from '@hrflow/shared';
import { describe, expect, it } from 'vitest';

const MIGRATION = fileURLToPath(
  new URL(
    '../../prisma/migrations/20261214100100_permission_catalogue/migration.sql',
    import.meta.url,
  ),
);

describe('permission catalogue migration', () => {
  it('inserts exactly the shared permission keys, in matrix order', () => {
    const keys = [...readFileSync(MIGRATION, 'utf8').matchAll(/\('([a-z]+\.[a-z]+)'/g)].map(
      ([, key]) => key,
    );
    expect(keys).toEqual([...PERMISSION_KEYS]);
  });
});
