// One function per table group; prisma/seed.ts runs them in order inside a transaction.
// Each step returns the id maps the next steps need (department code -> id, employee key -> id ...).
import {
  DEFAULT_LEAVE_ALLOWANCE_DAYS,
  DEFAULT_ROLE_PERMISSIONS,
  DEFAULT_TIME_ZONE,
  LEAVE_TYPE_KEYS,
  PERMISSION_GROUPS,
  ROLE_KEYS,
  countWorkingDays,
  zonedTimeToUtc,
  type LeaveTypeKey,
  type RoleKey,
  type WorkCalendar,
} from '@hrflow/shared';
import type { Prisma } from '../../src/generated/prisma/client.js';
import {
  COMPANY,
  DEFAULT_USED_LEAVE_DAYS,
  DEMO_YEAR,
  DEPARTMENTS,
  EMAIL_DOMAIN,
  EMPLOYEES,
  HOLIDAYS,
  LEAVE_REQUESTS,
  LEAVE_TYPE_NAMES,
  NEXT_REQUEST_NUMBER,
  ROLE_NAMES,
  USED_LEAVE_DAYS,
  type Bilingual,
  type SampleRequest,
} from './sample-data.js';

export type Transaction = Prisma.TransactionClient;
export type IdMap = Map<string, string>;
export type ContentLanguage = 'ar' | 'en';

export const asDate = (isoDate: string) => new Date(`${isoDate}T00:00:00Z`);
export const cairoInstant = (localDateTime: string) => {
  const [date = '', time = ''] = localDateTime.split(' ');
  return zonedTimeToUtc(date, time, DEFAULT_TIME_ZONE);
};
const pick = (text: Bilingual, language: ContentLanguage) => text[language];
const requireId = (map: IdMap, key: string) => {
  const id = map.get(key);
  if (!id) throw new Error(`Seed reference ${key} is missing`);
  return id;
};

export async function seedPermissionCatalogue(tx: Transaction): Promise<void> {
  const rows = PERMISSION_GROUPS.flatMap((group) =>
    group.keys.map((key) => ({ key, groupKey: group.group })),
  );
  for (const [sortOrder, row] of rows.entries()) {
    await tx.permission.upsert({
      where: { key: row.key },
      create: { ...row, sortOrder },
      update: { ...row, sortOrder },
    });
  }
}

export async function removeDemoCompany(tx: Transaction): Promise<void> {
  await tx.company.deleteMany({ where: { nameEn: COMPANY.name.en } });
}

export async function createCompany(tx: Transaction): Promise<string> {
  const company = await tx.company.create({
    data: {
      nameAr: COMPANY.name.ar,
      nameEn: COMPANY.name.en,
      addressAr: COMPANY.address.ar,
      addressEn: COMPANY.address.en,
      officeLatitude: COMPANY.officeLatitude,
      officeLongitude: COMPANY.officeLongitude,
      nextLeaveRequestNumber: NEXT_REQUEST_NUMBER,
    },
  });
  return company.id;
}

export async function createDepartments(tx: Transaction, companyId: string): Promise<IdMap> {
  const ids: IdMap = new Map();
  for (const [code, name] of Object.entries(DEPARTMENTS)) {
    const department = await tx.department.create({
      data: { companyId, code, nameAr: name.ar, nameEn: name.en },
    });
    ids.set(code, department.id);
  }
  return ids;
}

export async function createRoles(tx: Transaction, companyId: string): Promise<IdMap> {
  const ids: IdMap = new Map();
  for (const key of ROLE_KEYS) {
    const role = await tx.role.create({
      data: { companyId, key, nameAr: ROLE_NAMES[key].ar, nameEn: ROLE_NAMES[key].en },
    });
    await tx.rolePermission.createMany({
      data: DEFAULT_ROLE_PERMISSIONS[key].map((permissionKey) => ({
        companyId,
        roleId: role.id,
        permissionKey,
      })),
    });
    ids.set(key, role.id);
  }
  return ids;
}

export async function createLeaveTypes(tx: Transaction, companyId: string): Promise<IdMap> {
  const ids: IdMap = new Map();
  for (const key of LEAVE_TYPE_KEYS) {
    const leaveType = await tx.leaveType.create({
      data: {
        companyId,
        key,
        nameAr: LEAVE_TYPE_NAMES[key].ar,
        nameEn: LEAVE_TYPE_NAMES[key].en,
        yearlyAllowance: DEFAULT_LEAVE_ALLOWANCE_DAYS[key],
        isPaid: key !== 'unpaid',
        requiresAttachment: false,
      },
    });
    ids.set(key, leaveType.id);
  }
  return ids;
}

export async function createHolidays(tx: Transaction, companyId: string): Promise<void> {
  await tx.holiday.createMany({
    data: HOLIDAYS.map((holiday) => ({
      companyId,
      date: asDate(holiday.date),
      nameAr: holiday.name.ar,
      nameEn: holiday.name.en,
    })),
  });
}

interface UserReferences {
  companyId: string;
  passwordHash: string;
  departmentIds: IdMap;
  roleIds: IdMap;
}

export async function createUsers(tx: Transaction, references: UserReferences): Promise<IdMap> {
  const ids: IdMap = new Map();
  for (const employee of EMPLOYEES) {
    const user = await tx.user.create({
      data: {
        companyId: references.companyId,
        email: `${employee.emailLocalPart}@${EMAIL_DOMAIN}`,
        passwordHash: references.passwordHash,
        nameAr: employee.name.ar,
        nameEn: employee.name.en,
        phone: employee.phone,
        departmentId: requireId(references.departmentIds, employee.department),
        roleId: requireId(references.roleIds, employee.role satisfies RoleKey),
        status: employee.active ? 'active' : 'inactive',
        joinedOn: asDate(employee.joinedOn),
      },
    });
    ids.set(employee.key, user.id);
  }
  await linkManagers(tx, ids);
  return ids;
}

async function linkManagers(tx: Transaction, userIds: IdMap): Promise<void> {
  for (const employee of EMPLOYEES.filter((entry) => entry.managerKey)) {
    await tx.user.update({
      where: { id: requireId(userIds, employee.key) },
      data: { managerId: requireId(userIds, employee.managerKey ?? '') },
    });
  }
}

export async function createBalances(
  tx: Transaction,
  companyId: string,
  userIds: IdMap,
  leaveTypeIds: IdMap,
): Promise<void> {
  const limitedTypes = LEAVE_TYPE_KEYS.filter((key) => DEFAULT_LEAVE_ALLOWANCE_DAYS[key] !== null);
  const rows = EMPLOYEES.flatMap((employee) =>
    limitedTypes.map((type: LeaveTypeKey) => ({
      companyId,
      userId: requireId(userIds, employee.key),
      leaveTypeId: requireId(leaveTypeIds, type),
      year: DEMO_YEAR,
      allowanceDays: DEFAULT_LEAVE_ALLOWANCE_DAYS[type] ?? 0,
      usedDays: USED_LEAVE_DAYS[employee.key]?.[type] ?? DEFAULT_USED_LEAVE_DAYS[type] ?? 0,
    })),
  );
  await tx.leaveBalance.createMany({ data: rows });
}

interface RequestReferences {
  companyId: string;
  userIds: IdMap;
  leaveTypeIds: IdMap;
  calendar: WorkCalendar;
  language: ContentLanguage;
}

const STATUS_AFTER_EVENT = {
  created: 'draft',
  submitted: 'pending',
  approved: 'approved',
  rejected: 'rejected',
} as const;

function decisionOf(request: SampleRequest) {
  return request.audit.find((entry) => entry.event === 'approved' || entry.event === 'rejected');
}

export async function createLeaveRequests(
  tx: Transaction,
  references: RequestReferences,
): Promise<void> {
  for (const request of LEAVE_REQUESTS) {
    const decision = decisionOf(request);
    const submitted = request.audit.find((entry) => entry.event === 'submitted');
    const created = await tx.leaveRequest.create({
      data: {
        companyId: references.companyId,
        code: request.code,
        userId: requireId(references.userIds, request.employeeKey),
        leaveTypeId: requireId(references.leaveTypeIds, request.type),
        startDate: asDate(request.from),
        endDate: asDate(request.to),
        workingDays: countWorkingDays(request.from, request.to, references.calendar),
        reason: pick(request.reason, references.language),
        status: request.status,
        attachmentOriginalName: request.attachmentName,
        submittedAt: submitted ? cairoInstant(submitted.at) : null,
        decidedById: decision ? requireId(references.userIds, decision.byKey) : null,
        decidedAt: decision ? cairoInstant(decision.at) : null,
        createdAt: cairoInstant(request.audit[0]?.at ?? ''),
      },
    });
    await createRequestHistory(tx, references, request, created.id);
  }
}

async function createRequestHistory(
  tx: Transaction,
  references: RequestReferences,
  request: SampleRequest,
  requestId: string,
): Promise<void> {
  const { companyId, userIds, language } = references;
  let previousStatus: string | null = null;
  for (const entry of request.audit) {
    const nextStatus: string | null =
      entry.event === 'commented' ? previousStatus : STATUS_AFTER_EVENT[entry.event];
    await tx.auditLog.create({
      data: {
        companyId,
        actorId: requireId(userIds, entry.byKey),
        action: `leave_request.${entry.event}`,
        entityType: 'LeaveRequest',
        entityId: requestId,
        before: previousStatus ? { status: previousStatus } : undefined,
        after: { status: nextStatus },
        createdAt: cairoInstant(entry.at),
      },
    });
    previousStatus = nextStatus;
  }
  await tx.requestComment.createMany({
    data: request.comments.map((comment) => ({
      companyId,
      requestId,
      authorId: requireId(userIds, comment.byKey),
      body: pick(comment.text, language),
      createdAt: cairoInstant(comment.at),
    })),
  });
}
