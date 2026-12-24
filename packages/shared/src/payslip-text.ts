// The words of a payslip in both languages, and how each line was worked out. The page, the PDF and the Excel summary
// all read them here, so they always say the same thing.
import type { Locale } from './locale.js';
import { formatMoney } from './money.js';
import type { PayrollDayReason, PayslipLine, PayslipLineKind } from './payroll.js';

const HUNDRED = 100;

/** Shown beside the two fields people type in; HRFlow never calculates them. */
export const ACCOUNTANT_NOTE: Record<Locale, string> = {
  ar: 'تُدخل بعد المراجعة مع المحاسب',
  en: 'Enter after review with your accountant',
};

export const PAYSLIP_LINE_LABELS: Record<Locale, Record<PayslipLineKind, string>> = {
  ar: {
    base: 'المرتب الأساسي',
    allowance: 'بدل',
    absence: 'خصم غياب',
    unpaidLeave: 'خصم إجازة بدون أجر',
    sickLeave: 'خصم من أجر الإجازة المرضية',
    maternityLeave: 'خصم من أجر إجازة الوضع',
    lateness: 'خصم تأخير',
    deductionCap: 'رد ما زاد عن المرتب المستحق',
    recurringDeduction: 'خصم شهري',
    tax: 'الضريبة',
    insurance: 'التأمينات الاجتماعية',
    adjustment: 'تسوية',
    rounding: 'تقريب لأقرب جنيه',
  },
  en: {
    base: 'Base salary',
    allowance: 'Allowance',
    absence: 'Absence deduction',
    unpaidLeave: 'Unpaid leave deduction',
    sickLeave: 'Sick leave pay reduction',
    maternityLeave: 'Maternity leave pay reduction',
    lateness: 'Lateness deduction',
    deductionCap: 'Returned: more than the salary earned',
    recurringDeduction: 'Monthly deduction',
    tax: 'Tax',
    insurance: 'Social insurance',
    adjustment: 'Adjustment',
    rounding: 'Rounded to the nearest pound',
  },
};

export const PAYROLL_DAY_LABELS: Record<Locale, Record<PayrollDayReason, string>> = {
  ar: {
    absent: 'غياب بدون طلب إجازة',
    rejectedLeave: 'غياب بعد رفض طلب الإجازة',
    unpaidLeave: 'إجازة بدون أجر',
    sickLeave: 'إجازة مرضية بأجر جزئي',
    maternityLeave: 'إجازة وضع بأجر جزئي',
    late: 'تأخير',
    pendingOnTime: 'طلب إجازة قيد المراجعة، قُدّم في موعده',
    pendingLate: 'طلب إجازة قيد المراجعة، قُدّم متأخرًا',
    pendingNoBalance: 'طلب إجازة قيد المراجعة، والرصيد لا يكفي',
  },
  en: {
    absent: 'Absent without a leave request',
    rejectedLeave: 'Absent after the leave request was rejected',
    unpaidLeave: 'Unpaid leave',
    sickLeave: 'Partly paid sick leave',
    maternityLeave: 'Partly paid maternity leave',
    late: 'Late',
    pendingOnTime: 'Leave request waiting, sent in time',
    pendingLate: 'Leave request waiting, sent late',
    pendingNoBalance: 'Leave request waiting, the balance does not cover it',
  },
};

/** 250 → "2.5". */
export const daysText = (hundredths: number): string => String(hundredths / HUNDRED);

/** "Transport" for an allowance, otherwise the kind of line. */
export function lineLabel({ kind, details }: PayslipLine, locale: Locale): string {
  const label = PAYSLIP_LINE_LABELS[locale][kind];
  return details.name ? `${label}: ${details.name}` : label;
}

/** "12,000.00 EGP × 11 ÷ 31", or the reason of an adjustment; empty when there is nothing to work out. */
export function explainLine({ kind, details }: PayslipLine, locale: Locale): string {
  if (details.reason) return details.reason;
  if (kind === 'tax' || kind === 'insurance')
    return locale === 'ar' ? 'أدخلتها الشركة يدويًا' : 'Entered by hand by the company';
  const { monthlyPiasters, divisor, days, hundredthsOfDay, minutes, workMinutes } = details;
  if (monthlyPiasters === undefined || divisor === undefined) return '';
  const monthly = formatMoney(monthlyPiasters, locale);
  if (days !== undefined) return `${monthly} × ${String(days)} ÷ ${String(divisor)}`;
  if (minutes !== undefined && workMinutes !== undefined)
    return `${monthly} ÷ ${String(divisor)} ÷ ${String(workMinutes)} × ${String(minutes)}`;
  return `${monthly} ÷ ${String(divisor)} × ${daysText(hundredthsOfDay ?? 0)}`;
}
