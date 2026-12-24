// How a company's payroll is worked out: what one day is worth, rounding, lateness (off unless switched on), and how
// much of sick and maternity leave is paid. The company's own choices; none of them is a statement about the law.
import { z } from 'zod';

/** One day's pay: the monthly salary divided by 30, by the days of the month, or by its working days. */
export const DAILY_RATE_METHODS = ['thirty', 'calendar', 'working'] as const;
export type DailyRateMethod = (typeof DAILY_RATE_METHODS)[number];
/** The net pay to the piaster, or to the nearest pound with the difference on its own line. */
export const PAYROLL_ROUNDINGS = ['piaster', 'pound'] as const;
/** Off; by the minute; or a quarter or half of a day for every late day. */
export const LATENESS_RULES = ['off', 'minutes', 'quarterDay', 'halfDay'] as const;
export type LatenessRule = (typeof LATENESS_RULES)[number];

const FULL_PAY = 100;
const percentSchema = z.number().int().min(0).max(FULL_PAY);

export const payrollSettingsSchema = z.object({
  dailyRate: z.enum(DAILY_RATE_METHODS),
  rounding: z.enum(PAYROLL_ROUNDINGS),
  lateness: z.enum(LATENESS_RULES),
  /** Part of the day that sick and maternity leave pay, in percent. */
  sickPayPercent: percentSchema,
  maternityPayPercent: percentSchema,
});
export type PayrollSettings = z.infer<typeof payrollSettingsSchema>;

export const DEFAULT_PAYROLL_SETTINGS: PayrollSettings = {
  dailyRate: 'thirty',
  rounding: 'piaster',
  lateness: 'off',
  sickPayPercent: FULL_PAY,
  maternityPayPercent: FULL_PAY,
};

/** What is stored, with the default for anything missing or damaged. */
export function normalizePayrollSettings(stored: unknown): PayrollSettings {
  const fields = payrollSettingsSchema.partial().safeParse(stored);
  return { ...DEFAULT_PAYROLL_SETTINGS, ...(fields.success ? fields.data : {}) };
}
