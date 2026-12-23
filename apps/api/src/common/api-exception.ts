// The only exception type services throw for expected failures; the global filter turns it into { error, code }.
// throw new ApiException('INVALID_CREDENTIALS') — the HTTP status comes from the code, never from the caller.
import { HttpException, HttpStatus } from '@nestjs/common';
import type { ApiErrorCode } from '@hrflow/shared';

const STATUS_BY_CODE: Record<ApiErrorCode, HttpStatus> = {
  VALIDATION_FAILED: HttpStatus.BAD_REQUEST,
  INVALID_CREDENTIALS: HttpStatus.UNAUTHORIZED,
  ACCOUNT_DEACTIVATED: HttpStatus.FORBIDDEN,
  ACCOUNT_LOCKED: HttpStatus.TOO_MANY_REQUESTS,
  RATE_LIMITED: HttpStatus.TOO_MANY_REQUESTS,
  EMAIL_TAKEN: HttpStatus.CONFLICT,
  DEPARTMENT_IN_USE: HttpStatus.CONFLICT,
  DEPARTMENT_NAME_TAKEN: HttpStatus.CONFLICT,
  UNAUTHENTICATED: HttpStatus.UNAUTHORIZED,
  SESSION_EXPIRED: HttpStatus.UNAUTHORIZED,
  CSRF_FAILED: HttpStatus.FORBIDDEN,
  LINK_INVALID: HttpStatus.GONE,
  OTP_INVALID: HttpStatus.UNPROCESSABLE_ENTITY,
  OTP_EXPIRED: HttpStatus.GONE,
  OTP_LOCKED: HttpStatus.GONE,
  WRONG_PASSWORD: HttpStatus.UNPROCESSABLE_ENTITY,
  PASSWORD_RESET_REQUIRED: HttpStatus.FORBIDDEN,
  AVATAR_INVALID: HttpStatus.UNPROCESSABLE_ENTITY,
  FORBIDDEN: HttpStatus.FORBIDDEN,
  DEMO_READ_ONLY: HttpStatus.FORBIDDEN,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  ROLE_LOCKED: HttpStatus.CONFLICT,
  CANNOT_CHANGE_SELF: HttpStatus.CONFLICT,
  OWN_EMAIL_LOCKED: HttpStatus.CONFLICT,
  OWNER_PROTECTED: HttpStatus.CONFLICT,
  NEW_OWNER_NOT_ADMIN: HttpStatus.CONFLICT,
  OUTSIDE_OFFICE_ZONE: HttpStatus.UNPROCESSABLE_ENTITY,
  LOCATION_INACCURATE: HttpStatus.UNPROCESSABLE_ENTITY,
  ALREADY_CHECKED_IN: HttpStatus.CONFLICT,
  NOT_CHECKED_IN: HttpStatus.CONFLICT,
  ALREADY_CHECKED_OUT: HttpStatus.CONFLICT,
  LEAVE_IN_PAST: HttpStatus.UNPROCESSABLE_ENTITY,
  NO_WORKING_DAYS: HttpStatus.UNPROCESSABLE_ENTITY,
  INSUFFICIENT_BALANCE: HttpStatus.UNPROCESSABLE_ENTITY,
  CASUAL_TOO_LONG: HttpStatus.UNPROCESSABLE_ENTITY,
  CASUAL_YEAR_LIMIT: HttpStatus.UNPROCESSABLE_ENTITY,
  CHILDBIRTH_TOO_LONG: HttpStatus.UNPROCESSABLE_ENTITY,
  CHILDBIRTH_LIMIT: HttpStatus.UNPROCESSABLE_ENTITY,
  EXAM_NOTICE: HttpStatus.UNPROCESSABLE_ENTITY,
  HAJJ_SERVICE: HttpStatus.UNPROCESSABLE_ENTITY,
  SERVICE_TOO_SHORT: HttpStatus.UNPROCESSABLE_ENTITY,
  HAJJ_LIMIT: HttpStatus.UNPROCESSABLE_ENTITY,
  HAJJ_TOO_LONG: HttpStatus.UNPROCESSABLE_ENTITY,
  MATERNITY_NOT_ELIGIBLE: HttpStatus.UNPROCESSABLE_ENTITY,
  MATERNITY_GENDER_MISSING: HttpStatus.UNPROCESSABLE_ENTITY,
  MATERNITY_LIMIT: HttpStatus.UNPROCESSABLE_ENTITY,
  MATERNITY_TOO_LONG: HttpStatus.UNPROCESSABLE_ENTITY,
  LEAVE_OVERLAP: HttpStatus.CONFLICT,
  HOLIDAY_EXISTS: HttpStatus.CONFLICT,
  HOLIDAY_CHANGES_LEAVE: HttpStatus.CONFLICT,
  DAY_OFF_CONFIRMATION: HttpStatus.CONFLICT,
  EARLY_CHECKOUT_CONFIRMATION: HttpStatus.CONFLICT,
  ADJUSTMENT_BELOW_ZERO: HttpStatus.UNPROCESSABLE_ENTITY,
  REQUEST_STATE_CHANGED: HttpStatus.CONFLICT,
  REJECTION_REASON_KEPT: HttpStatus.CONFLICT,
  ATTACHMENT_INVALID: HttpStatus.UNPROCESSABLE_ENTITY,
  ATTACHMENT_MISMATCH: HttpStatus.UNPROCESSABLE_ENTITY,
  ATTACHMENT_REQUIRED: HttpStatus.UNPROCESSABLE_ENTITY,
  PAYLOAD_TOO_LARGE: HttpStatus.PAYLOAD_TOO_LARGE,
  INTERNAL: HttpStatus.INTERNAL_SERVER_ERROR,
};

const MESSAGE_BY_CODE: Record<ApiErrorCode, string> = {
  VALIDATION_FAILED: 'The request is not valid.',
  INVALID_CREDENTIALS: 'Email or password is incorrect.',
  ACCOUNT_DEACTIVATED: 'This account is deactivated. Contact your company admin.',
  ACCOUNT_LOCKED: 'Too many failed attempts. Try again later.',
  RATE_LIMITED: 'Too many requests. Try again later.',
  EMAIL_TAKEN: 'An account with this email already exists.',
  DEPARTMENT_IN_USE: 'People still belong to this department.',
  DEPARTMENT_NAME_TAKEN: 'Another department already has this name.',
  UNAUTHENTICATED: 'Sign in to continue.',
  SESSION_EXPIRED: 'Your session has ended. Sign in again.',
  CSRF_FAILED: 'The request could not be verified.',
  LINK_INVALID: 'This step was already used or has expired.',
  OTP_INVALID: 'The code is not correct.',
  OTP_EXPIRED: 'The code has expired. Ask for a new one.',
  OTP_LOCKED: 'Too many wrong codes. Ask for a new one.',
  WRONG_PASSWORD: 'The current password is not correct.',
  PASSWORD_RESET_REQUIRED: 'Choose a new password with a code from your e-mail before signing in.',
  AVATAR_INVALID: 'The picture must be a JPG, PNG or WebP image.',
  FORBIDDEN: 'You do not have permission to do this.',
  DEMO_READ_ONLY: 'This is turned off in the demo.',
  NOT_FOUND: 'Not found.',
  ROLE_LOCKED: 'The Company Admin role has full access and cannot be edited.',
  CANNOT_CHANGE_SELF: 'You cannot change your own role or deactivate your own account.',
  OWN_EMAIL_LOCKED: 'Change your own email on your profile page, with your password and a code.',
  OWNER_PROTECTED: 'Only the owner can change the owner’s role, status or email.',
  NEW_OWNER_NOT_ADMIN: 'Ownership can only go to an active Company Admin.',
  OUTSIDE_OFFICE_ZONE: 'You are outside the office zone.',
  LOCATION_INACCURATE: 'Your location is not precise enough to check in.',
  ALREADY_CHECKED_IN: 'You have already checked in today.',
  NOT_CHECKED_IN: 'You have not checked in today.',
  ALREADY_CHECKED_OUT: 'You have already checked out today.',
  LEAVE_IN_PAST: 'The leave period has already started.',
  NO_WORKING_DAYS: 'The selected period has no working days.',
  INSUFFICIENT_BALANCE: 'Not enough balance for this period.',
  CASUAL_TOO_LONG: 'This is longer than casual leave allows at a time.',
  CASUAL_YEAR_LIMIT: 'This goes over the casual leave allowed this year.',
  CHILDBIRTH_TOO_LONG: 'Childbirth leave is the day of the birth only.',
  CHILDBIRTH_LIMIT: 'Childbirth leave has already been taken the most times allowed.',
  EXAM_NOTICE: 'Exam leave must be asked for earlier than this.',
  HAJJ_SERVICE: 'Hajj leave needs five continuous years with this employer.',
  SERVICE_TOO_SHORT:
    'Annual and casual leave start after the months of service the policy sets (Art. 124).',
  HAJJ_LIMIT: 'Hajj leave is granted once during the service.',
  HAJJ_TOO_LONG: 'This is longer than Hajj leave allows.',
  MATERNITY_GENDER_MISSING:
    'Maternity leave needs your gender on file. Ask HR to record it, then try again.',
  MATERNITY_NOT_ELIGIBLE:
    'Maternity leave is not available on this record. Ask HR if this is wrong.',
  MATERNITY_LIMIT: 'Maternity leave has already been taken the most times allowed.',
  MATERNITY_TOO_LONG: 'This is longer than maternity leave allows.',
  LEAVE_OVERLAP: 'There is already a request on some of these days.',
  HOLIDAY_EXISTS: 'The calendar already has a holiday on this day.',
  HOLIDAY_CHANGES_LEAVE: 'This change affects approved leave. Confirm it to continue.',
  DAY_OFF_CONFIRMATION: 'Today is a day off. Confirm it to check in.',
  EARLY_CHECKOUT_CONFIRMATION: 'The working day is not over. Confirm it to check out.',
  ADJUSTMENT_BELOW_ZERO: 'This adjustment would make the available balance negative.',
  REQUEST_STATE_CHANGED: 'The request was already submitted or reviewed.',
  REJECTION_REASON_KEPT: 'The reason of a rejection cannot be deleted.',
  ATTACHMENT_INVALID: 'The attachment must be a PDF, JPG or PNG file.',
  ATTACHMENT_MISMATCH: 'The content of the attachment does not match its type.',
  ATTACHMENT_REQUIRED: 'This leave needs an attachment.',
  PAYLOAD_TOO_LARGE: 'The request is too large.',
  INTERNAL: 'Something went wrong.',
};

export function statusOf(code: ApiErrorCode): HttpStatus {
  return STATUS_BY_CODE[code];
}

export function messageOf(code: ApiErrorCode): string {
  return MESSAGE_BY_CODE[code];
}

export class ApiException extends HttpException {
  constructor(
    readonly code: ApiErrorCode,
    readonly fields?: Record<string, string>,
    /** Seconds the client should wait (RATE_LIMITED, ACCOUNT_LOCKED); sent in the body and as Retry-After. */
    readonly retryAfterSeconds?: number,
    /** How many people's approved leave would change (HOLIDAY_CHANGES_LEAVE). */
    readonly people?: number,
  ) {
    super(messageOf(code), statusOf(code));
  }
}
