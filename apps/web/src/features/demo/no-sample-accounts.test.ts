// The public demo signs in with one click, and the server alone knows the account (docs/DEMO.md): no sample address,
// password or build flag may end up in the bundle. That the route answers 404 when the demo is off is tested in the API.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { EMPLOYEES } from '../../../../api/src/demo/data/sample-data';
import { describe, expect, it } from 'vitest';

const SOURCE = join(import.meta.dirname, '..', '..');
const FORBIDDEN = [
  'VITE_DEMO',
  'SEED_DEFAULT_PASSWORD',
  ...EMPLOYEES.map((person) => `${person.emailLocalPart}@`),
];

function sourceFiles(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(tsx?|css)$/.test(name) && !name.endsWith('.test.ts') ? [path] : [];
  });
}

describe('the web app knows no demo account', () => {
  it('no bundled source holds a sample address, a password or a flag', () => {
    const found = sourceFiles(SOURCE).flatMap((path) => {
      const text = readFileSync(path, 'utf8');
      return FORBIDDEN.filter((word) => text.includes(word)).map((word) => `${path}: ${word}`);
    });
    expect(found).toEqual([]);
  });
});
