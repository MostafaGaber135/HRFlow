// Sensitive employee details, kept apart from the rest of the record: only people with `pp.sens` read or change them,
// and the audit log records which fields changed, never their values. Each field exists for one leave rule only
// (Law 14 of 2025, pending legal review); none is required, and unknown simply means the rule is not applied:
// - birthDate: 30 days of annual leave from the 50th birthday (Art. 124).
// - gender: maternity leave is a female worker's right (Art. 54).
// - disability: 45 days of annual leave for persons with disabilities and of short stature (Art. 124).
// - hardship: 7 more days for hazardous, unhealthy or remote work, as set by ministerial decision (Art. 124).
// - priorServiceMonths: service with earlier employers counts toward the ten years for 30 days (Art. 124).
import { z } from 'zod';
import { genderSchema } from './domain.js';
import { isoDateSchema } from './working-days.js';

/** Fifty years: a longer earlier career is a typing slip. */
export const MAX_PRIOR_SERVICE_MONTHS = 600;
/** Earliest birth date accepted. */
export const MIN_BIRTH_DATE = '1930-01-01';

export const employeeSensitiveSchema = z.object({
  birthDate: isoDateSchema.refine((date) => date >= MIN_BIRTH_DATE).nullable(),
  gender: genderSchema.nullable(),
  disability: z.boolean().nullable(),
  hardship: z.boolean().nullable(),
  priorServiceMonths: z.number().int().min(0).max(MAX_PRIOR_SERVICE_MONTHS).nullable(),
});
export type EmployeeSensitive = z.infer<typeof employeeSensitiveSchema>;

export const SENSITIVE_FIELDS = Object.keys(
  employeeSensitiveSchema.shape,
) as (keyof EmployeeSensitive)[];

export const EMPTY_SENSITIVE: EmployeeSensitive = {
  birthDate: null,
  gender: null,
  disability: null,
  hardship: null,
  priorServiceMonths: null,
};
