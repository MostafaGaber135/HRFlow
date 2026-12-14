// Turns a stored attendance row into the API shape: ISO instants for the times, nothing else from the row.
import type { AttendanceRecord } from '@hrflow/shared';
import type { AttendanceStatus } from '../generated/prisma/client.js';

export const ATTENDANCE_RECORD_SELECT = {
  status: true,
  checkInAt: true,
  checkOutAt: true,
  minutesLate: true,
} as const;

interface StoredRecord {
  status: AttendanceStatus;
  checkInAt: Date | null;
  checkOutAt: Date | null;
  minutesLate: number;
}

export function toAttendanceRecord(row: StoredRecord): AttendanceRecord {
  return {
    status: row.status,
    checkInAt: row.checkInAt?.toISOString() ?? null,
    checkOutAt: row.checkOutAt?.toISOString() ?? null,
    minutesLate: row.minutesLate,
  };
}
