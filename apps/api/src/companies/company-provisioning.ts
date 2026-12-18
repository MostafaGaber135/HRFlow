// Creates what every new company starts with: the three system roles with the default permission matrix,
// the design's six departments, the eight leave types and the leave policy at the legal baseline (Law 14 of 2025,
// pending legal review). Used by company sign-up and by the seed.
import {
  DEFAULT_DEPARTMENTS,
  DEFAULT_LEAVE_POLICY,
  DEFAULT_LEAVE_TYPE_NAMES,
  DEFAULT_ROLE_NAMES,
  DEFAULT_ROLE_PERMISSIONS,
  LEAVE_TYPE_KEYS,
  LEGAL_BASELINE,
  ROLE_KEYS,
  leaveYearOf,
  type IsoDate,
  type LeaveTypeKey,
  type RoleKey,
} from '@hrflow/shared';
import type { Prisma } from '../generated/prisma/client.js';

export type Transaction = Prisma.TransactionClient;

/** A new company's leave columns: the legal baseline, with its three-year account starting this leave year. */
export function defaultLeaveSettings(today: IsoDate) {
  return {
    leavePolicy: DEFAULT_LEAVE_POLICY as unknown as Prisma.InputJsonObject,
    leaveBaselineVersion: LEGAL_BASELINE.version,
    leaveAccountStartYear: leaveYearOf(today, DEFAULT_LEAVE_POLICY.leaveYearStartMonth),
  };
}

export async function createSystemRoles(
  tx: Transaction,
  companyId: string,
): Promise<Map<RoleKey, string>> {
  const ids = new Map<RoleKey, string>();
  for (const key of ROLE_KEYS) {
    const name = DEFAULT_ROLE_NAMES[key];
    const role = await tx.role.create({
      data: { companyId, key, nameAr: name.ar, nameEn: name.en },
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

export async function createDefaultDepartments(
  tx: Transaction,
  companyId: string,
): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  for (const [code, name] of Object.entries(DEFAULT_DEPARTMENTS)) {
    const department = await tx.department.create({
      data: { companyId, code, nameAr: name.ar, nameEn: name.en },
    });
    ids.set(code, department.id);
  }
  return ids;
}

export async function createDefaultLeaveTypes(
  tx: Transaction,
  companyId: string,
): Promise<Map<LeaveTypeKey, string>> {
  const ids = new Map<LeaveTypeKey, string>();
  for (const key of LEAVE_TYPE_KEYS) {
    const name = DEFAULT_LEAVE_TYPE_NAMES[key];
    const leaveType = await tx.leaveType.create({
      data: {
        companyId,
        key,
        nameAr: name.ar,
        nameEn: name.en,
      },
    });
    ids.set(key, leaveType.id);
  }
  return ids;
}
