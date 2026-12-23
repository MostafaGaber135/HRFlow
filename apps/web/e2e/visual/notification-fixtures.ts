// The notifications the prototype shows each sample person, as GET /api/notifications would return them.
import type { NotificationItem, NotificationList, RoleKey } from '@hrflow/shared';
import { EMPLOYEES } from '../../../api/src/demo/data/sample-data';
import { DEMO_NOW } from './attendance-fixtures';
import { sampleRequestId } from './leave-fixtures';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const nameOf = (key: string) => EMPLOYEES.find((person) => person.key === key)?.name ?? null;
const requestOf = (code: string, own: boolean) => ({ id: sampleRequestId(code), own });

type Sample = Omit<NotificationItem, 'id' | 'at' | 'read' | 'actorName' | 'request'> &
  Partial<Pick<NotificationItem, 'read' | 'actorName' | 'request'>> & { age: number };

const SAMPLES: Record<RoleKey, Sample[]> = {
  employee: [
    {
      messageKey: 'attendance.checkInReminder',
      params: { deadline: '09:15' },
      tone: 'info',
      age: 0,
    },
    {
      messageKey: 'leave.commented',
      params: { requestCode: 'R-1042' },
      actorName: nameOf('e2'),
      request: requestOf('R-1042', true),
      tone: 'info',
      age: 11 * DAY,
      read: true,
    },
    {
      messageKey: 'leave.approved',
      params: { requestCode: 'R-1042', leaveType: 'annual' },
      request: requestOf('R-1042', true),
      tone: 'success',
      age: 11 * DAY,
      read: true,
    },
  ],
  manager: [
    {
      messageKey: 'leave.submitted',
      params: { requestCode: 'R-1052', leaveType: 'sick' },
      actorName: nameOf('e3'),
      request: requestOf('R-1052', false),
      tone: 'warning',
      age: 60 * MINUTE,
    },
    {
      messageKey: 'leave.submitted',
      params: { requestCode: 'R-1051', leaveType: 'casual' },
      actorName: nameOf('e1'),
      request: requestOf('R-1051', false),
      tone: 'warning',
      age: DAY,
    },
    {
      messageKey: 'attendance.lateCheckIn',
      params: { time: '09:34' },
      actorName: nameOf('e3'),
      tone: 'info',
      age: 20 * MINUTE,
    },
  ],
  admin: [
    { messageKey: 'employees.joined', params: { count: 3 }, tone: 'info', age: 60 * MINUTE },
    {
      messageKey: 'policy.leaveUpdated',
      params: { leaveType: 'annual', days: 21 },
      tone: 'success',
      age: 3 * DAY,
      read: true,
    },
  ],
};

export function sampleNotifications(role: RoleKey): NotificationList {
  return {
    items: SAMPLES[role].map(({ age, ...item }, index) => ({
      actorName: null,
      request: null,
      read: false,
      ...item,
      id: `00000000-0000-4003-b000-${String(index).padStart(12, '0')}`,
      at: new Date(DEMO_NOW.getTime() - age).toISOString(),
    })),
  };
}
