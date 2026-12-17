// Guards the removal of the quick demo sign-in row: no source file that ends up in the bundle may bring it back,
// with sample addresses, a flag to switch it on, or its strings.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SOURCE = join(import.meta.dirname, '..', '..');
const FORBIDDEN = [
  'VITE_DEMO_SIGN_IN',
  'DemoSignIn',
  'quickDemo',
  'demo-sign-in',
  'ahmed.mohamed@',
  'sara.ali@',
  'hoda.fathy@',
];

function sourceFiles(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(tsx?|css)$/.test(name) && !name.endsWith('.test.ts') ? [path] : [];
  });
}

describe('the login pages have no demo shortcuts', () => {
  it('no bundled source mentions the demo row, its flag or the sample addresses', () => {
    const found = sourceFiles(SOURCE).flatMap((path) => {
      const text = readFileSync(path, 'utf8');
      return FORBIDDEN.filter((word) => text.includes(word)).map((word) => `${path}: ${word}`);
    });
    expect(found).toEqual([]);
  });
});
