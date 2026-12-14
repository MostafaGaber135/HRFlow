// Creates what every new company starts with: the three system roles with the default permission matrix,
// the design's six departments and the four leave types with the design's allowances. Used by company sign-up and by the seed.
import {
  DEFAULT_DEPARTMENTS,
  DEFAULT_LEAVE_ALLOWANCE_DAYS,
  DEFAULT_LEAVE_TYPE_NAMES,
  DEFAULT_ROLE_NAMES,
  DEFAULT_ROLE_PERMISSIONS,
  LEAVE_TYPE_KEYS,
  ROLE_KEYS,
  type LeaveTypeKey,
  type RoleKey,
} from '@hrflow/shared';
import type { Prisma } from '../generated/prisma/client.js';

export type Transaction = Prisma.TransactionClient;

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
        yearlyAllowance: DEFAULT_LEAVE_ALLOWANCE_DAYS[key],
        isPaid: key !== 'unpaid',
        requiresAttachment: false,
      },
    });
    ids.set(key, leaveType.id);
  }
  return ids;
}
