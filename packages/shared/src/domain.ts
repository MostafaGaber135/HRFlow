// Domain vocabulary shared by web and api: roles, leave types, request and attendance statuses.
// Import the `*_KEYS` arrays for iteration and the Zod enums to validate input.
import { z } from 'zod';

export const ROLE_KEYS = ['employee', 'manager', 'admin'] as const;
export const roleKeySchema = z.enum(ROLE_KEYS);
export type RoleKey = z.infer<typeof roleKeySchema>;

export const LEAVE_TYPE_KEYS = ['annual', 'sick', 'casual', 'unpaid'] as const;
export const leaveTypeKeySchema = z.enum(LEAVE_TYPE_KEYS);
export type LeaveTypeKey = z.infer<typeof leaveTypeKeySchema>;

export const REQUEST_STATUSES = ['draft', 'pending', 'approved', 'rejected'] as const;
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
export const EMPLOYEE_STATUSES = ['active', 'invited', 'inactive'] as const;
export const employeeStatusSchema = z.enum(EMPLOYEE_STATUSES);
export type EmployeeStatus = z.infer<typeof employeeStatusSchema>;

export const NOTIFICATION_TONES = ['info', 'success', 'warning', 'danger'] as const;
export const notificationToneSchema = z.enum(NOTIFICATION_TONES);
export type NotificationTone = z.infer<typeof notificationToneSchema>;
