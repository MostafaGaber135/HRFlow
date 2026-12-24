// Payroll contracts: salaries, the monthly run, payslips and their lines. Amounts are whole piasters (money.ts). Only
// payroll.view reads other people's; everybody reads their own payslip once its month is approved.
import { z } from 'zod';
import { bilingualSchema } from './common-schemas.js';
import { leaveTypeKeySchema, requestStatusSchema } from './domain.js';
import { localeSchema } from './locale.js';
import { amountSchema, signedAmountSchema } from './money.js';
import { payrollSettingsSchema } from './payroll-settings.js';
import { isoDateSchema } from './working-days.js';

export const PAY_ITEM_NAME_MAX_LENGTH = 80;
export const PAYROLL_REASON_MIN_LENGTH = 3;
export const PAYROLL_REASON_MAX_LENGTH = 300;

/** YYYY-MM. */
export const payrollMonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);
export type PayrollMonth = z.infer<typeof payrollMonthSchema>;

const reasonSchema = z
  .string()
  .trim()
  .min(PAYROLL_REASON_MIN_LENGTH)
  .max(PAYROLL_REASON_MAX_LENGTH);
const positiveAmountSchema = amountSchema.min(1);

export const PAY_ITEM_KINDS = ['allowance', 'deduction'] as const;
export const payItemKindSchema = z.enum(PAY_ITEM_KINDS);
export type PayItemKind = z.infer<typeof payItemKindSchema>;

export const salaryInputSchema = z.object({
  amountPiasters: positiveAmountSchema,
  startsOn: isoDateSchema,
});
export type SalaryInput = z.infer<typeof salaryInputSchema>;

export const payItemInputSchema = z.object({
  kind: payItemKindSchema,
  name: z.string().trim().min(1).max(PAY_ITEM_NAME_MAX_LENGTH),
  amountPiasters: positiveAmountSchema,
  startsOn: isoDateSchema,
});
export type PayItemInput = z.infer<typeof payItemInputSchema>;

export const payItemEndSchema = z.object({ endsOn: isoDateSchema });
export type PayItemEnd = z.infer<typeof payItemEndSchema>;
/** Null: the person has not left. */
export const leavingDateSchema = z.object({ leftOn: isoDateSchema.nullable() });
export type LeavingDate = z.infer<typeof leavingDateSchema>;

const personSchema = z.object({
  id: z.uuid(),
  name: bilingualSchema,
  department: bilingualSchema.nullable(),
});

export const payrollPersonRowSchema = personSchema.extend({
  active: z.boolean(),
  /** What applies today; null when no salary was entered or it starts later. */
  salaryPiasters: amountSchema.nullable(),
  allowancesPiasters: amountSchema,
  deductionsPiasters: amountSchema,
});
export type PayrollPersonRow = z.infer<typeof payrollPersonRowSchema>;
export const payrollPeopleSchema = z.array(payrollPersonRowSchema);
export type PayrollPeople = z.infer<typeof payrollPeopleSchema>;

export const payrollPersonSchema = personSchema.extend({
  active: z.boolean(),
  joinedOn: isoDateSchema,
  leftOn: isoDateSchema.nullable(),
  /** Changes must start on this day or later: every month before it is approved. Null: nothing is approved yet. */
  openFrom: isoDateSchema.nullable(),
  /** Newest first. */
  salaries: z.array(
    z.object({
      id: z.uuid(),
      amountPiasters: amountSchema,
      startsOn: isoDateSchema,
      by: bilingualSchema,
      removable: z.boolean(),
    }),
  ),
  items: z.array(
    z.object({
      id: z.uuid(),
      kind: payItemKindSchema,
      name: z.string(),
      amountPiasters: amountSchema,
      startsOn: isoDateSchema,
      endsOn: isoDateSchema.nullable(),
      removable: z.boolean(),
    }),
  ),
});
export type PayrollPerson = z.infer<typeof payrollPersonSchema>;

export const PAYROLL_STATUSES = ['draft', 'review', 'approved'] as const;
export const payrollStatusSchema = z.enum(PAYROLL_STATUSES);
export type PayrollStatus = z.infer<typeof payrollStatusSchema>;

/** Why a day appears in the calculation. */
export const PAYROLL_DAY_REASONS = [
  'absent',
  'rejectedLeave',
  'unpaidLeave',
  'sickLeave',
  'maternityLeave',
  'late',
  /** Asked for in time, the balance covers it, and nobody has decided it yet: never deducted. */
  'pendingOnTime',
  /** Nobody has decided it, and it was sent late or the balance does not cover it: the owner chooses. */
  'pendingLate',
  'pendingNoBalance',
] as const;
export const payrollDayReasonSchema = z.enum(PAYROLL_DAY_REASONS);
export type PayrollDayReason = z.infer<typeof payrollDayReasonSchema>;

export const PAYROLL_DAY_OUTCOMES = ['deducted', 'waived', 'undecided', 'kept'] as const;
export const payrollDayOutcomeSchema = z.enum(PAYROLL_DAY_OUTCOMES);
export type PayrollDayOutcome = z.infer<typeof payrollDayOutcomeSchema>;

export const payrollDaySchema = z.object({
  date: isoDateSchema,
  reason: payrollDayReasonSchema,
  outcome: payrollDayOutcomeSchema,
  /** Part of the day's pay, 0 to 100; 0 for lateness counted in minutes. */
  percent: z.number().int().min(0).max(100),
  minutesLate: z.number().int().min(0),
  leaveType: leaveTypeKeySchema.nullable(),
  request: z.object({ id: z.uuid(), code: z.string(), status: requestStatusSchema }).nullable(),
});
export type PayrollDay = z.infer<typeof payrollDaySchema>;

export const PAYSLIP_LINE_KINDS = [
  'base',
  'allowance',
  'absence',
  'unpaidLeave',
  'sickLeave',
  'maternityLeave',
  'lateness',
  'deductionCap',
  'recurringDeduction',
  'tax',
  'insurance',
  'adjustment',
  'rounding',
] as const;
export const payslipLineKindSchema = z.enum(PAYSLIP_LINE_KINDS);
export type PayslipLineKind = z.infer<typeof payslipLineKindSchema>;

/** The numbers a line was worked out from. */
export const payslipLineDetailsSchema = z.object({
  /** The monthly amount the line is a part of. */
  monthlyPiasters: amountSchema.optional(),
  from: isoDateSchema.optional(),
  to: isoDateSchema.optional(),
  /** Days paid (or deducted, in hundredths of a day) and what they are divided by. */
  days: z.number().int().optional(),
  hundredthsOfDay: z.number().int().optional(),
  divisor: z.number().int().optional(),
  minutes: z.number().int().optional(),
  workMinutes: z.number().int().optional(),
  name: z.string().optional(),
  reason: z.string().optional(),
});
export type PayslipLineDetails = z.infer<typeof payslipLineDetailsSchema>;

export const payslipLineSchema = z.object({
  kind: payslipLineKindSchema,
  amountPiasters: signedAmountSchema,
  details: payslipLineDetailsSchema,
});
export type PayslipLine = z.infer<typeof payslipLineSchema>;

export const PAYROLL_WARNINGS = [
  'netBelowZero',
  'noPaidDays',
  'salaryMissing',
  'salaryStartsLater',
  'notTracked',
  'deductionsCapped',
] as const;
export const payrollWarningSchema = z.enum(PAYROLL_WARNINGS);
export type PayrollWarning = z.infer<typeof payrollWarningSchema>;

export const monthSummarySchema = z.object({
  attended: z.number().int().min(0),
  late: z.number().int().min(0),
  minutesLate: z.number().int().min(0),
  absent: z.number().int().min(0),
  leave: z.number().int().min(0),
  daysOffWorked: z.number().int().min(0),
});
export type MonthSummary = z.infer<typeof monthSummarySchema>;

/** Everything a payslip says besides its lines, stored with it. */
export const payslipSnapshotSchema = z.object({
  name: bilingualSchema,
  employeeNumber: z.string(),
  jobTitle: z.string().nullable(),
  department: bilingualSchema.nullable(),
  company: bilingualSchema,
  /** The salary on the last day paid. */
  salaryPiasters: amountSchema,
  /** The days of the month the person was employed. */
  from: isoDateSchema,
  to: isoDateSchema,
  settings: payrollSettingsSchema,
  attendance: monthSummarySchema,
  days: z.array(payrollDaySchema),
  /** Hundredths of a day, lateness by the minute left out. */
  deductedHundredths: z.number().int().min(0),
  warnings: z.array(payrollWarningSchema),
});
export type PayslipSnapshot = z.infer<typeof payslipSnapshotSchema>;

export const payslipSchema = z.object({
  id: z.uuid(),
  month: payrollMonthSchema,
  status: payrollStatusSchema,
  approvedAt: z.iso.datetime().nullable(),
  /** Whether it is the reader's own. */
  own: z.boolean(),
  snapshot: payslipSnapshotSchema,
  lines: z.array(payslipLineSchema),
  grossPiasters: amountSchema,
  deductionsPiasters: amountSchema,
  netPiasters: amountSchema,
  shortfallPiasters: amountSchema,
});
export type Payslip = z.infer<typeof payslipSchema>;

export const myPayslipsSchema = z.array(
  z.object({ id: z.uuid(), month: payrollMonthSchema, netPiasters: amountSchema }),
);
export type MyPayslips = z.infer<typeof myPayslipsSchema>;

const runTotalsSchema = z.object({
  people: z.number().int().min(0),
  grossPiasters: z.number().int().min(0),
  deductionsPiasters: z.number().int().min(0),
  netPiasters: z.number().int().min(0),
});

export const payrollRunRowSchema = z.object({
  id: z.uuid(),
  month: payrollMonthSchema,
  status: payrollStatusSchema,
  approvedAt: z.iso.datetime().nullable(),
  totals: runTotalsSchema,
});
export type PayrollRunRow = z.infer<typeof payrollRunRowSchema>;

export const payrollRunListSchema = z.object({
  /** Newest first. */
  runs: z.array(payrollRunRowSchema),
  /** Months a run can be started for, newest first. */
  openMonths: z.array(payrollMonthSchema),
  /** The day the company joined HRFlow; there is no payroll for months before it. */
  startedOn: isoDateSchema,
});
export type PayrollRunList = z.infer<typeof payrollRunListSchema>;

export const payrollAdjustmentSchema = z.object({
  id: z.uuid(),
  userId: z.uuid(),
  amountPiasters: signedAmountSchema,
  reason: z.string(),
});

/** A leave request decided after an earlier month was approved; the owner adds or ignores it. */
export const payrollSuggestionSchema = z.object({
  runId: z.uuid(),
  requestId: z.uuid(),
  requestCode: z.string(),
  requestStatus: requestStatusSchema,
  month: payrollMonthSchema,
  person: personSchema,
  dates: z.array(isoDateSchema),
  amountPiasters: signedAmountSchema,
});
export type PayrollSuggestion = z.infer<typeof payrollSuggestionSchema>;

export const payrollRunSchema = payrollRunRowSchema.extend({
  calculatedAt: z.iso.datetime(),
  /** Something it was worked out from has changed since; it must be calculated again before approval. */
  outdated: z.boolean(),
  /** The month is over, so it can be approved. */
  monthEnded: z.boolean(),
  /** People employed this month without a salary: they get no payslip. */
  withoutSalary: z.array(personSchema),
  payslips: z.array(
    payslipSchema.omit({ month: true, status: true, approvedAt: true, own: true }).extend({
      userId: z.uuid(),
      taxPiasters: amountSchema.nullable(),
      insurancePiasters: amountSchema.nullable(),
      adjustments: z.array(payrollAdjustmentSchema.omit({ userId: true })),
      /** Reasons the owner gave for "Don't deduct". Kept out of the payslip its owner reads. */
      waiveReasons: z.record(isoDateSchema, z.string()),
    }),
  ),
  suggestions: z.array(payrollSuggestionSchema),
});
export type PayrollRun = z.infer<typeof payrollRunSchema>;
export type PayrollRunPayslip = PayrollRun['payslips'][number];

export const createRunSchema = z.object({ month: payrollMonthSchema });
export type CreateRun = z.infer<typeof createRunSchema>;
export const approveRunSchema = z.object({ confirm: z.boolean().default(false) });
export type ApproveRun = z.infer<typeof approveRunSchema>;

/** "Don't deduct" needs a reason; null goes back to the rule. */
export const dayDecisionSchema = z.discriminatedUnion('choice', [
  z.object({
    userId: z.uuid(),
    date: isoDateSchema,
    choice: z.literal('waive'),
    reason: reasonSchema,
  }),
  z.object({ userId: z.uuid(), date: isoDateSchema, choice: z.enum(['deduct', 'reset']) }),
]);
export type DayDecision = z.infer<typeof dayDecisionSchema>;

/** Typed in after a review with the accountant; null leaves the field empty. */
export const manualFieldsSchema = z.object({
  userId: z.uuid(),
  taxPiasters: amountSchema.nullable(),
  insurancePiasters: amountSchema.nullable(),
});
export type ManualFields = z.infer<typeof manualFieldsSchema>;

export const adjustmentInputSchema = z.object({
  userId: z.uuid(),
  amountPiasters: signedAmountSchema.refine((amount) => amount !== 0),
  reason: reasonSchema,
});
export type AdjustmentInput = z.infer<typeof adjustmentInputSchema>;

export const suggestionAnswerSchema = z.object({
  runId: z.uuid(),
  requestId: z.uuid(),
  action: z.enum(['add', 'ignore']),
  reason: reasonSchema,
});
export type SuggestionAnswer = z.infer<typeof suggestionAnswerSchema>;

export const payrollFileQuerySchema = z.object({ locale: localeSchema });
export type PayrollFileQuery = z.infer<typeof payrollFileQuerySchema>;

const MONTH_LENGTH = 7;
export const monthOf = (date: string): PayrollMonth => date.slice(0, MONTH_LENGTH);
export const firstDayOf = (month: PayrollMonth): string => `${month}-01`;
export function lastDayOf(month: PayrollMonth): string {
  const [year = 0, number = 1] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10);
}
/** addMonthsTo('2026-12', 1) → '2027-01'. */
export function addMonthsTo(month: PayrollMonth, count: number): PayrollMonth {
  const [year = 0, number = 1] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number - 1 + count, 1)).toISOString().slice(0, MONTH_LENGTH);
}
