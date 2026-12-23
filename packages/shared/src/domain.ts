// Domain vocabulary shared by web and api: roles, leave types, request and attendance statuses.
// Import the `*_KEYS` arrays for iteration and the Zod enums to validate input.
import { z } from 'zod';

export const ROLE_KEYS = ['employee', 'manager', 'admin'] as const;
export const roleKeySchema = z.enum(ROLE_KEYS);
export type RoleKey = z.infer<typeof roleKeySchema>;

/** Leave types under Law 14 of 2025 (see leave-catalogue.ts), in the order they are offered. */
export const LEAVE_TYPE_KEYS = [
  'annual',
  'casual',
  'sick',
  'maternity',
  'childbirth',
  'exam',
  'hajj',
  'unpaid',
] as const;
export const leaveTypeKeySchema = z.enum(LEAVE_TYPE_KEYS);
export type LeaveTypeKey = z.infer<typeof leaveTypeKeySchema>;

export const REQUEST_STATUSES = ['draft', 'pending', 'approved', 'rejected', 'cancelled'] as const;
export const requestStatusSchema = z.enum(REQUEST_STATUSES);
export type RequestStatus = z.infer<typeof requestStatusSchema>;

export const ATTENDANCE_STATUSES = [
  'present',
  'late',
  'absent',
  'leave',
  'weekend',
  'holiday',
] as const;
export const attendanceStatusSchema = z.enum(ATTENDANCE_STATUSES);
export type AttendanceStatus = z.infer<typeof attendanceStatusSchema>;

/** "invited": added by an admin and has not accepted the invite yet, so cannot sign in. */
/** Recorded only to apply Art. 54 (maternity leave); null when HR has not recorded it. */
export const GENDERS = ['female', 'male'] as const;
export const genderSchema = z.enum(GENDERS);
export type Gender = z.infer<typeof genderSchema>;

export const EMPLOYEE_STATUSES = ['active', 'invited', 'inactive'] as const;
export const employeeStatusSchema = z.enum(EMPLOYEE_STATUSES);
export type EmployeeStatus = z.infer<typeof employeeStatusSchema>;

export const NOTIFICATION_TONES = ['info', 'success', 'warning', 'danger'] as const;
export const notificationToneSchema = z.enum(NOTIFICATION_TONES);
export type NotificationTone = z.infer<typeof notificationToneSchema>;
