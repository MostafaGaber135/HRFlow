// "My month": one person's own attendance, leave and deducted days in one month. The days come from the same
// calculation as payroll; amounts appear only with the approved payslip.
import { z } from 'zod';
import { isoDateSchema } from './working-days.js';
import { leaveTypeKeySchema } from './domain.js';
import {
  monthSummarySchema,
  payrollDaySchema,
  payrollMonthSchema,
  payslipLineSchema,
} from './payroll.js';
import { amountSchema } from './money.js';

export const myMonthQuerySchema = z.object({ month: payrollMonthSchema.optional() });
export type MyMonthQuery = z.infer<typeof myMonthQuerySchema>;

export const myMonthSchema = z.object({
  month: payrollMonthSchema,
  /** The first and last month that can be chosen. */
  firstMonth: payrollMonthSchema,
  /** Why there is nothing before `firstMonth`: the company started using HRFlow, or the person joined it. */
  start: z.object({ on: isoDateSchema, reason: z.enum(['company', 'joined']) }),
  currentMonth: payrollMonthSchema,
  /** The month's payroll is approved; until then days may still change. */
  final: z.boolean(),
  attendance: monthSummarySchema,
  /** This leave year. `remaining` is null for types without a balance. */
  leave: z.array(
    z.object({
      type: leaveTypeKeySchema,
      used: z.number().int(),
      remaining: z.number().int().nullable(),
      pending: z.number().int().min(0),
    }),
  ),
  days: z.array(payrollDaySchema),
  deductedHundredths: z.number().int().min(0),
  payslip: z
    .object({ id: z.uuid(), netPiasters: amountSchema, lines: z.array(payslipLineSchema) })
    .nullable(),
});
export type MyMonth = z.infer<typeof myMonthSchema>;
