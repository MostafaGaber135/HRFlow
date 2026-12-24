// The one error shape every API failure returns, { error, code }, and the closed list of codes.
// The web app maps `code` to a translated message; `error` is a plain English fallback for logs and tools.
import { z } from 'zod';

export const API_ERROR_CODES = [
  'VALIDATION_FAILED',
  'INVALID_CREDENTIALS',
  /** The right password for an account an admin deactivated. A wrong one stays INVALID_CREDENTIALS. */
  'ACCOUNT_DEACTIVATED',
  'ACCOUNT_LOCKED',
  'RATE_LIMITED',
  'EMAIL_TAKEN',
  'UNAUTHENTICATED',
  'SESSION_EXPIRED',
  'CSRF_FAILED',
  'LINK_INVALID',
  'OTP_INVALID',
  'OTP_EXPIRED',
  'OTP_LOCKED',
  'WRONG_PASSWORD',
  /** The right password, but "This wasn't me" locked it: a new one is chosen with a code first. */
  'PASSWORD_RESET_REQUIRED',
  'AVATAR_INVALID',
  'FORBIDDEN',
  'DEMO_READ_ONLY',
  'NOT_FOUND',
  'ROLE_LOCKED',
  'CANNOT_CHANGE_SELF',
  /** Your own address changes on the profile page only, with the password and a mailed code. */
  'OWN_EMAIL_LOCKED',
  /** Only the owner may change the owner's role, status or address. */
  'OWNER_PROTECTED',
  /** Ownership goes only to an active Company Admin who has accepted their invite. */
  'NEW_OWNER_NOT_ADMIN',
  /** People still belong to it; deleting it again with unassign=true leaves them without a department. */
  'DEPARTMENT_IN_USE',
  /** Another department already has this Arabic or English name. */
  'DEPARTMENT_NAME_TAKEN',
  'OUTSIDE_OFFICE_ZONE',
  'LOCATION_INACCURATE',
  'ALREADY_CHECKED_IN',
  'NOT_CHECKED_IN',
  'ALREADY_CHECKED_OUT',
  'LEAVE_IN_PAST',
  'NO_WORKING_DAYS',
  'SERVICE_TOO_SHORT',
  'INSUFFICIENT_BALANCE',
  'CASUAL_TOO_LONG',
  'CASUAL_YEAR_LIMIT',
  'CHILDBIRTH_TOO_LONG',
  'CHILDBIRTH_LIMIT',
  'EXAM_NOTICE',
  'HAJJ_SERVICE',
  'HAJJ_LIMIT',
  'HAJJ_TOO_LONG',
  'MATERNITY_NOT_ELIGIBLE',
  'MATERNITY_GENDER_MISSING',
  'MATERNITY_LIMIT',
  'MATERNITY_TOO_LONG',
  'LEAVE_OVERLAP',
  'HOLIDAY_EXISTS',
  'HOLIDAY_CHANGES_LEAVE',
  'DAY_OFF_CONFIRMATION',
  'EARLY_CHECKOUT_CONFIRMATION',
  'ADJUSTMENT_BELOW_ZERO',
  'REQUEST_STATE_CHANGED',
  'REJECTION_REASON_KEPT',
  'ATTACHMENT_INVALID',
  /** The name is allowed, but the content is something else or damaged. */
  'ATTACHMENT_MISMATCH',
  'ATTACHMENT_REQUIRED',
  /** This month already has a payroll run. */
  'PAYROLL_RUN_EXISTS',
  /** The date belongs to a month whose payroll is approved, or the run itself is. */
  'PAYROLL_LOCKED',
  /** Only a draft can be edited, and only a reviewed run approved. */
  'PAYROLL_STATE_CHANGED',
  /** Attendance, leave or salaries changed since the last calculation. */
  'PAYROLL_OUTDATED',
  /** Late requests nobody decided still need "deduct" or "don't deduct". */
  'PAYROLL_UNDECIDED_DAYS',
  /** The month is not over yet. */
  'PAYROLL_MONTH_OPEN',
  /** The run has warnings; approving it again with `confirm` goes ahead. */
  'PAYROLL_CONFIRMATION',
  'PAYLOAD_TOO_LARGE',
  'INTERNAL',
] as const;

export const apiErrorCodeSchema = z.enum(API_ERROR_CODES);
export type ApiErrorCode = z.infer<typeof apiErrorCodeSchema>;

export const apiErrorSchema = z.object({
  error: z.string(),
  code: apiErrorCodeSchema,
  /** Field-level problems, only for VALIDATION_FAILED. Messages are codes, never echoed input. */
  fields: z.record(z.string(), z.string()).optional(),
  /** On every 429 (RATE_LIMITED, ACCOUNT_LOCKED): the real wait, the same number as the Retry-After header. */
  retryAfterSeconds: z.number().int().positive().optional(),
  /** Only for HOLIDAY_CHANGES_LEAVE: how many people's approved leave would change. */
  people: z.number().int().positive().optional(),
});
export type ApiError = z.infer<typeof apiErrorSchema>;
