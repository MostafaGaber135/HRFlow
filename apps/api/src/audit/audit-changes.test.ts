// What the activity log says changed: names of details only. Also that every action the code writes is listed, or is
// known to be internal, so none goes missing from the page and none appears by accident.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AUDIT_ACTIONS, INTERNAL_AUDIT_ACTIONS } from '@hrflow/shared';
import { describe, expect, it } from 'vitest';
import { changedFields } from './audit-changes.js';

const SOURCE = fileURLToPath(new URL('..', import.meta.url));
const ACTION =
  /'((?:employee|account|session|attendance|role|company|department|holiday|report|leave)\.[a-z_]+)'/g;
/** Keys of notifications, which look the same. */
const NOTIFICATIONS = [
  'leave.submitted',
  'leave.approved',
  'leave.rejected',
  'leave.commented',
  'leave.withdrawn',
];

function actionsInCode(): string[] {
  const files = readdirSync(SOURCE, { recursive: true, encoding: 'utf8' }).filter(
    (file) => file.endsWith('.ts') && !file.endsWith('.test.ts') && !/generated|^mail/.test(file),
  );
  const found = files.flatMap((file) =>
    [...readFileSync(join(SOURCE, file), 'utf8').matchAll(ACTION)].map((match) => match[1] ?? ''),
  );
  return [...new Set(found)].filter((action) => !NOTIFICATIONS.includes(action));
}

describe('BUG-F5 the activity log', () => {
  it('BUG-F5 knows every action the code writes', () => {
    const known: readonly string[] = [...AUDIT_ACTIONS, ...INTERNAL_AUDIT_ACTIONS];
    expect(actionsInCode().filter((action) => !known.includes(action))).toEqual([]);
  });

  it('BUG-F5 never lists an internal action', () => {
    for (const action of INTERNAL_AUDIT_ACTIONS) expect(AUDIT_ACTIONS).not.toContain(action);
  });

  it('names what changed and drops keys it does not know', () => {
    const before = { name: { ar: 'أ', en: 'A' }, roleKey: 'employee', phone: '1', secret: 'x' };
    const after = { name: { ar: 'أ', en: 'A' }, roleKey: 'manager', phone: '2', secret: 'y' };
    expect(changedFields({ action: 'employee.updated', before, after }, true)).toEqual([
      'role',
      'phone',
    ]);
  });

  it('names a sensitive detail only to readers who may see such details', () => {
    const change = {
      action: 'employee.sensitive_updated',
      before: null,
      after: { changed: ['disability'] },
    };
    expect(changedFields(change, true)).toEqual(['disability']);
    expect(changedFields(change, false)).toEqual(['sensitive']);
  });
});
