// Default bilingual names for the system roles, departments and leave types every new company starts with.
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

/** Departments every new company starts with: the six in the design's sample company. */
export const DEFAULT_DEPARTMENTS: Record<string, Bilingual> = {
  it: { ar: 'تقنية المعلومات', en: 'IT' },
  sales: { ar: 'المبيعات', en: 'Sales' },
  cs: { ar: 'خدمة العملاء', en: 'Customer Service' },
  ops: { ar: 'العمليات', en: 'Operations' },
  hr: { ar: 'الموارد البشرية', en: 'Human Resources' },
  fin: { ar: 'المالية', en: 'Finance' },
};

export const DEFAULT_LEAVE_TYPE_NAMES: Record<LeaveTypeKey, Bilingual> = {
  annual: { ar: 'إجازة سنوية', en: 'Annual leave' },
  casual: { ar: 'إجازة عارضة', en: 'Casual leave' },
  sick: { ar: 'إجازة مرضية', en: 'Sick leave' },
  maternity: { ar: 'إجازة وضع', en: 'Maternity leave' },
  childbirth: { ar: 'إجازة يوم الولادة', en: 'Childbirth day' },
  exam: { ar: 'إجازة امتحان', en: 'Exam leave' },
  hajj: { ar: 'إجازة حج أو زيارة بيت المقدس', en: 'Hajj or Jerusalem leave' },
  unpaid: { ar: 'إجازة بدون أجر', en: 'Unpaid leave' },
};
