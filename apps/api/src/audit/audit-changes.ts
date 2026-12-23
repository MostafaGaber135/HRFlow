// Which details an audit row changed, by name only. Values never leave this file: a key that is not in the table
// below is dropped, so a detail stored in the future stays private until somebody names it here.
import type { AuditField } from '@hrflow/shared';

const FIELD_OF: Readonly<Record<string, AuditField>> = {
  name: 'name',
  nameAr: 'name',
  nameEn: 'name',
  email: 'email',
  phone: 'phone',
  jobTitle: 'jobTitle',
  departmentId: 'department',
  managerId: 'manager',
  roleKey: 'role',
  status: 'status',
  joinedOn: 'joinedOn',
  permissions: 'permissions',
  ownerId: 'owner',
  workStart: 'workingHours',
  workEnd: 'workingHours',
  workingDays: 'workingHours',
  gracePeriodMinutes: 'workingHours',
  address: 'officeLocation',
  office: 'officeLocation',
  radiusMeters: 'officeLocation',
  officeRestricted: 'officeLocation',
  date: 'date',
  kind: 'kind',
};
const SENSITIVE: readonly AuditField[] = [
  'birthDate',
  'gender',
  'disability',
  'hardship',
  'priorServiceMonths',
];

type Stored = Readonly<Record<string, unknown>>;

export interface StoredChange {
  action: string;
  before: unknown;
  after: unknown;
}

export function asRecord(value: unknown): Stored | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Stored)
    : null;
}

/** The names stored with a change to sensitive details; readers without pp.sens only learn that there was one. */
function sensitiveFields(after: unknown, seesSensitive: boolean): AuditField[] {
  if (!seesSensitive) return ['sensitive'];
  const names = asRecord(after)?.changed;
  return SENSITIVE.filter((field) => Array.isArray(names) && names.includes(field));
}

export function changedFields(
  { action, before, after }: StoredChange,
  seesSensitive: boolean,
): AuditField[] {
  if (action === 'employee.sensitive_updated') return sensitiveFields(after, seesSensitive);
  if (action === 'company.leave_policy_updated') return ['leaveRules'];
  // Approving or activating already says what happened to the status.
  if (action.startsWith('leave_request.') || /^employee\.(de)?activated$/.test(action)) return [];
  const [was, is] = [asRecord(before), asRecord(after)];
  if (!was || !is) return [];
  const keys = [...new Set([...Object.keys(was), ...Object.keys(is)])];
  const differing = keys.filter((key) => JSON.stringify(was[key]) !== JSON.stringify(is[key]));
  return [...new Set(differing.flatMap((key) => FIELD_OF[key] ?? []))];
}
