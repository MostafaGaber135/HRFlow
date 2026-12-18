// The permission catalogue is written by migrations: the first inserts it, later ones add keys and move the order.
// Replayed in order, they must give exactly the shared keys in matrix order.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PERMISSION_KEYS } from '@hrflow/shared';
import { describe, expect, it } from 'vitest';

const MIGRATIONS = fileURLToPath(new URL('../../prisma/migrations', import.meta.url));
const ROW = /\('([a-z]+\.[a-z]+)', '([a-z]+)', (\d+)\)/g;

function catalogueAfterMigrations(): string[] {
  const order = new Map<string, number>();
  for (const folder of readdirSync(MIGRATIONS).sort()) {
    const file = join(MIGRATIONS, folder, 'migration.sql');
    let sql: string;
    try {
      sql = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    if (!sql.includes('INSERT INTO "Permission"')) continue;
    for (const [, key, , sortOrder] of sql.matchAll(ROW)) order.set(key ?? '', Number(sortOrder));
  }
  return [...order].sort(([, a], [, b]) => a - b).map(([key]) => key);
}

describe('permission catalogue migrations', () => {
  it('give exactly the shared permission keys, in matrix order', () => {
    expect(catalogueAfterMigrations()).toEqual([...PERMISSION_KEYS]);
  });
});
