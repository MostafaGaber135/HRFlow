// Default bilingual names for the system roles and leave types every new company starts with.
// Used by company sign-up and by the seed; a company can rename them later.
import type { LeaveTypeKey, RoleKey } from './domain.js';

export interface Bilingual {
  ar: string;
  en: string;
}

export const DEFAULT_ROLE_NAMES: Record<RoleKey, Bilingual> = {
  employee: { ar: 'موظف', en: 'Employee' },
  manager: { ar: 'مدير', en: 'Manager' },
  admin: { ar: 'مدير الشركة', en: 'Company Admin' },
};

export const DEFAULT_LEAVE_TYPE_NAMES: Record<LeaveTypeKey, Bilingual> = {
  annual: { ar: 'سنوية', en: 'Annual' },
  sick: { ar: 'مرضية', en: 'Sick' },
  casual: { ar: 'عارضة', en: 'Casual' },
  unpaid: { ar: 'بدون أجر', en: 'Unpaid' },
};
