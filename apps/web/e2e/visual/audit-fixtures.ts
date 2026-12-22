// A sample activity log: thirty entries by HR and the system, cut into pages the way the API does.
import {
  AUDIT_ACTIONS,
  AUDIT_PAGE_SIZE,
  auditEntityOf,
  type AuditEntry,
  type AuditPage,
} from '@hrflow/shared';
import { SAMPLE_EMPLOYEE_LIST } from './employee-fixtures';

const DEMO_MORNING = Date.parse('2026-12-14T06:52:00Z');
const HOUR_MS = 3_600_000;
const people = SAMPLE_EMPLOYEE_LIST.items.map(({ id, name }) => ({ id, name }));

/** One entry per action, so every wording is on screen somewhere. */
const ENTRIES: readonly AuditEntry[] = AUDIT_ACTIONS.map((action, index) => {
  const entity = auditEntityOf(action);
  const person = people[index % people.length];
  const code = action.startsWith('leave_request.') ? `R-${String(1040 + index)}` : null;
  return {
    id: `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    at: new Date(DEMO_MORNING - index * HOUR_MS).toISOString(),
    actor: action === 'report.monthly_generated' ? null : (people[7] ?? null),
    entity,
    action,
    subject: ['report', 'company'].includes(entity) ? null : { name: person?.name ?? null, code },
    changed: action === 'employee.updated' ? ['phone', 'role'] : [],
  };
});

export const SAMPLE_AUDIT_ACTORS = people;

export function sampleAudit(query: URLSearchParams): AuditPage {
  const page = Number(query.get('page') ?? '1');
  const matching = ENTRIES.filter(
    (entry) =>
      (!query.get('entity') || entry.entity === query.get('entity')) &&
      (!query.get('action') || entry.action === query.get('action')),
  );
  const items = matching.slice((page - 1) * AUDIT_PAGE_SIZE, page * AUDIT_PAGE_SIZE);
  return { items, total: matching.length, page, pageSize: AUDIT_PAGE_SIZE };
}
