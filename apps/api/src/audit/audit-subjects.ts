// Whom or what audit rows are about, looked up once for a whole page: people, leave requests and roles by id;
// departments and holidays by the name stored with the change, because they may be gone.
import type { AuditEntry } from '@hrflow/shared';
import type { TenantClient } from '../tenancy/tenant-prisma.service.js';
import { asRecord } from './audit-changes.js';

type Subject = AuditEntry['subject'];
interface Row {
  action: string;
  entityType: string;
  entityId: string;
  before: unknown;
  after: unknown;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const MONTH = /^\d{4}-\d{2}$/;
const NAMES = { nameAr: true, nameEn: true } as const;
const both = (row: { nameAr: string; nameEn: string }) => ({ ar: row.nameAr, en: row.nameEn });

/** Attendance is filed under "<person>:<day>"; a handover is about the new owner. */
function personIn(row: Row): string | null {
  if (row.action === 'company.ownership_transferred') {
    const owner = asRecord(row.after)?.ownerId;
    return typeof owner === 'string' && UUID.test(owner) ? owner : null;
  }
  if (!['employee', 'account', 'attendance', 'payroll'].includes(row.entityType)) return null;
  const id = row.entityId.split(':')[0] ?? '';
  return UUID.test(id) ? id : null;
}

/** The name in a department or holiday row: { nameAr, nameEn } or { name: { ar, en } }. */
function storedName({ before, after }: Row): Subject {
  const stored = asRecord(after) ?? asRecord(before);
  const name = asRecord(stored?.name) ?? { ar: stored?.nameAr, en: stored?.nameEn };
  if (typeof name.ar !== 'string' || typeof name.en !== 'string') return null;
  return { name: { ar: name.ar, en: name.en }, code: null };
}

async function lookUp(db: TenantClient, rows: readonly Row[]): Promise<Map<string, Subject>> {
  const idsOf = (type: string) =>
    rows.filter((row) => row.entityType === type).map((row) => row.entityId);
  const [people, requests, roles] = await Promise.all([
    db.user.findMany({
      where: { id: { in: rows.flatMap((row) => personIn(row) ?? []) } },
      select: { id: true, ...NAMES },
    }),
    db.leaveRequest.findMany({
      where: { id: { in: idsOf('LeaveRequest') } },
      select: { id: true, code: true, user: { select: NAMES } },
    }),
    db.role.findMany({ where: { id: { in: idsOf('role') } }, select: { id: true, ...NAMES } }),
  ]);
  const named = [...people, ...roles].map((row) => [row.id, { name: both(row), code: null }]);
  const coded = requests.map((row) => [row.id, { name: both(row.user), code: row.code }]);
  return new Map([...named, ...coded] as [string, Subject][]);
}

/** The person, with the month when it was about one; or the month alone. */
function payrollSubject(row: Row, found: ReadonlyMap<string, Subject>): Subject {
  if (MONTH.test(row.entityId)) return { name: null, code: row.entityId };
  const person = found.get(row.entityId);
  const month = asRecord(row.after)?.month;
  return person ? { ...person, code: typeof month === 'string' ? month : null } : null;
}

export async function findSubjects(
  db: TenantClient,
  rows: readonly Row[],
): Promise<(row: Row) => Subject> {
  const found = await lookUp(db, rows);
  return (row) => {
    if (row.entityType === 'payroll') return payrollSubject(row, found);
    return ['department', 'holiday'].includes(row.entityType)
      ? storedName(row)
      : (found.get(personIn(row) ?? row.entityId) ?? null);
  };
}
