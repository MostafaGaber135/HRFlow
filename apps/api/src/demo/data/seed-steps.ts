// One function per table group; demo-company.ts and prisma/seed.ts run them in order inside a transaction.
// Each step returns the id maps the next steps need (department code -> id, employee key -> id ...).
import {
  DEFAULT_LEAVE_POLICY,
  DEFAULT_TIME_ZONE,
  PERMISSION_GROUPS,
  splitLeaveDays,
  totalDays,
  zonedTimeToUtc,
  type Bilingual,
  type RoleKey,
  type WorkCalendar,
} from '@hrflow/shared';
import {
  createDefaultDepartments,
  createDefaultLeaveTypes,
  createSystemRoles,
  defaultLeaveSettings,
} from '../../companies/company-provisioning.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { SAMPLE_FILE_MIME_TYPE, sampleMedicalReport } from './sample-file.js';
import {
  COMPANY,
  DEFAULT_USED_LEAVE_DAYS,
  DEMO_YEAR,
  EMPLOYEES,
  HOLIDAYS,
  NEXT_REQUEST_NUMBER,
  USED_LEAVE_DAYS,
  type SampleRequest,
} from './sample-data.js';

export type Transaction = Prisma.TransactionClient;
export type IdMap = Map<string, string>;
export type ContentLanguage = 'ar' | 'en';
/** Stores a file for a company and returns its storage key. */
export type SaveFile = (companyId: string, content: Buffer) => Promise<string>;

const MILLISECONDS_PER_MINUTE = 60_000;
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

/** Returns the storage keys of the files its requests had; they are deleted once the new data is saved. */
export async function removeDemoCompany(tx: Transaction): Promise<string[]> {
  const requests = await tx.leaveRequest.findMany({
    where: { company: { nameEn: COMPANY.name.en }, attachmentStorageKey: { not: null } },
    select: { attachmentStorageKey: true },
  });
  await tx.company.deleteMany({ where: { nameEn: COMPANY.name.en } });
  return requests.flatMap((request) => request.attachmentStorageKey ?? []);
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
      ...defaultLeaveSettings(`${String(DEMO_YEAR)}-01-01`),
      createdAt: asDate(`${String(DEMO_YEAR)}-01-01`),
    },
  });
  return company.id;
}

export async function createDepartments(tx: Transaction, companyId: string): Promise<IdMap> {
  return createDefaultDepartments(tx, companyId);
}

export async function createRoles(tx: Transaction, companyId: string): Promise<IdMap> {
  return new Map(await createSystemRoles(tx, companyId));
}

export async function createLeaveTypes(tx: Transaction, companyId: string): Promise<IdMap> {
  return new Map(await createDefaultLeaveTypes(tx, companyId));
}

export async function createHolidays(tx: Transaction, companyId: string): Promise<void> {
  await tx.holiday.createMany({
    data: HOLIDAYS.map((holiday) => ({
      companyId,
      date: asDate(holiday.date),
      nameAr: holiday.name.ar,
      nameEn: holiday.name.en,
      // Both are on the State's fixed-date list (Art. 129).
      kind: 'official' as const,
    })),
  });
}

/** Added on the first day of the year, in order: attendance counts from then (docs/ATTENDANCE.md). */
export const addedAt = (year: number, index: number) =>
  new Date(asDate(`${String(year)}-01-01`).getTime() + index * MILLISECONDS_PER_MINUTE);

interface UserReferences {
  companyId: string;
  /** The part after the @ of everybody's address. */
  domain: string;
  passwordHash: string;
  departmentIds: IdMap;
  roleIds: IdMap;
}

export async function createUsers(tx: Transaction, references: UserReferences): Promise<IdMap> {
  const ids: IdMap = new Map();
  for (const [index, employee] of EMPLOYEES.entries()) {
    const user = await tx.user.create({
      data: {
        companyId: references.companyId,
        email: `${employee.emailLocalPart}@${references.domain}`,
        passwordHash: references.passwordHash,
        nameAr: employee.name.ar,
        nameEn: employee.name.en,
        phone: employee.phone,
        departmentId: requireId(references.departmentIds, employee.department),
        roleId: requireId(references.roleIds, employee.role satisfies RoleKey),
        // The sample company has one admin, who is also its owner.
        isOwner: employee.role === 'admin',
        emailVerifiedAt: new Date(),
        status: employee.active ? 'active' : 'inactive',
        joinedOn: asDate(employee.joinedOn),
        createdAt: addedAt(DEMO_YEAR, index),
      },
    });
    ids.set(employee.key, user.id);
  }
  await linkManagers(tx, ids);
  return ids;
}

/** Only where there is none, so a title somebody edited stays. */
export async function writeJobTitles(
  tx: Transaction,
  userIds: IdMap,
  language: ContentLanguage,
): Promise<void> {
  for (const { key, jobTitle } of EMPLOYEES)
    await tx.user.updateMany({
      where: { id: requireId(userIds, key), jobTitle: null },
      data: { jobTitle: pick(jobTitle, language) },
    });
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
  const rows = EMPLOYEES.map((employee) => ({
    companyId,
    userId: requireId(userIds, employee.key),
    leaveTypeId: requireId(leaveTypeIds, 'annual'),
    year: DEMO_YEAR,
    allowanceDays: 0,
    usedDays: chargedToAnnual(employee.key),
  }));
  await tx.leaveBalance.createMany({ data: rows });
}

/** Annual and casual days taken before the sample requests, both charged to the annual row. */
export function chargedToAnnual(employeeKey: string): number {
  const used = { ...DEFAULT_USED_LEAVE_DAYS, ...USED_LEAVE_DAYS[employeeKey] };
  return (used.annual ?? 0) + (used.casual ?? 0);
}

interface RequestReferences {
  companyId: string;
  userIds: IdMap;
  leaveTypeIds: IdMap;
  calendar: WorkCalendar;
  language: ContentLanguage;
  requests: readonly SampleRequest[];
  saveFile: SaveFile;
}

const nameOf = (key: string) =>
  EMPLOYEES.find((person) => person.key === key)?.name ?? { ar: key, en: key };

async function attachmentOf(request: SampleRequest, references: RequestReferences) {
  const { companyId, saveFile } = references;
  if (!request.attachmentName) return {};
  const content = await sampleMedicalReport({
    name: nameOf(request.employeeKey),
    language: references.language,
    requestCode: request.code,
    from: request.from,
    to: request.to,
  });
  return {
    attachmentOriginalName: request.attachmentName,
    attachmentStorageKey: await saveFile(companyId, content),
    attachmentMimeType: SAMPLE_FILE_MIME_TYPE,
    attachmentSizeBytes: content.length,
  };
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
  for (const request of references.requests) {
    const decision = decisionOf(request);
    const submitted = request.audit.find((entry) => entry.event === 'submitted');
    const days = splitLeaveDays(
      request.type,
      request,
      references.calendar,
      DEFAULT_LEAVE_POLICY.leaveYearStartMonth,
    );
    const created = await tx.leaveRequest.create({
      data: {
        companyId: references.companyId,
        code: request.code,
        userId: requireId(references.userIds, request.employeeKey),
        leaveTypeId: requireId(references.leaveTypeIds, request.type),
        startDate: asDate(request.from),
        endDate: asDate(request.to),
        workingDays: totalDays(days),
        years: {
          create: days.map((part) => ({ ...part, companyId: references.companyId })),
        },
        reason: pick(request.reason, references.language),
        status: request.status,
        ...(await attachmentOf(request, references)),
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
