// Turns a stored user (with department and role) into the EmployeeRow the screen shows; the password hash
// and login counters are never selected, so they cannot leak into a response.
import { formatEmployeeNumber, roleKeySchema, type EmployeeRow } from '@hrflow/shared';

const ISO_DATE_LENGTH = 10;

export const EMPLOYEE_ROW_SELECT = {
  id: true,
  employeeNumber: true,
  nameAr: true,
  nameEn: true,
  email: true,
  phone: true,
  status: true,
  isOwner: true,
  awaitingPassword: true,
  inviteExpiresAt: true,
  joinedOn: true,
  jobTitle: true,
  manager: { select: { id: true, nameAr: true, nameEn: true } },
  department: { select: { id: true, nameAr: true, nameEn: true } },
  role: { select: { id: true, key: true, nameAr: true, nameEn: true } },
} as const;

export interface StoredEmployee {
  id: string;
  employeeNumber: number;
  nameAr: string;
  nameEn: string;
  email: string;
  phone: string | null;
  status: 'active' | 'inactive';
  isOwner: boolean;
  awaitingPassword: boolean;
  inviteExpiresAt: Date | null;
  joinedOn: Date;
  jobTitle: string | null;
  manager: { id: string; nameAr: string; nameEn: string } | null;
  department: { id: string; nameAr: string; nameEn: string } | null;
  role: { id: string; key: string; nameAr: string; nameEn: string };
}

/** A row for somebody who may edit people: with the address and the number. */
export type ManagedEmployee = EmployeeRow & { email: string };

/** The same person for a viewer without pp.edit. */
export function withoutContact(row: EmployeeRow): EmployeeRow {
  return { ...row, email: null, phone: null, employeeNumber: null };
}

export function toEmployeeRow(user: StoredEmployee): ManagedEmployee {
  return {
    id: user.id,
    name: { ar: user.nameAr, en: user.nameEn },
    email: user.email,
    phone: user.phone,
    employeeNumber: formatEmployeeNumber(user.employeeNumber),
    manager: user.manager
      ? { id: user.manager.id, name: { ar: user.manager.nameAr, en: user.manager.nameEn } }
      : null,
    department: user.department
      ? { id: user.department.id, name: { ar: user.department.nameAr, en: user.department.nameEn } }
      : null,
    role: {
      id: user.role.id,
      key: roleKeySchema.parse(user.role.key),
      name: { ar: user.role.nameAr, en: user.role.nameEn },
    },
    status: user.status === 'active' && user.awaitingPassword ? 'invited' : user.status,
    isOwner: user.isOwner,
    inviteExpiresAt: user.awaitingPassword ? (user.inviteExpiresAt?.toISOString() ?? null) : null,
    joinedOn: user.joinedOn.toISOString().slice(0, ISO_DATE_LENGTH),
    jobTitle: user.jobTitle,
  };
}
