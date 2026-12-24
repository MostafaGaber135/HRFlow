// When a waiting request is worth a reminder, day by day.
import { expect, it } from 'vitest';
import { dueReminders } from './leave-reminders.job.js';

it.each([
  ['the day after it was sent', '2026-10-20', '2026-10-10', '2026-10-11', []],
  ['after two days', '2026-10-20', '2026-10-10', '2026-10-12', ['leave.reminderWaiting']],
  [
    'on the day before it starts',
    '2026-10-20',
    '2026-10-10',
    '2026-10-19',
    ['leave.reminderWaiting', 'leave.reminderStarting'],
  ],
  ['sent today for tomorrow', '2026-10-20', '2026-10-19', '2026-10-19', []],
  ['once it starts', '2026-10-20', '2026-10-10', '2026-10-20', ['leave.startedUndecided']],
  ['sent on its first day', '2026-10-20', '2026-10-20', '2026-10-20', []],
  [
    'sent on its first day, a day later',
    '2026-10-20',
    '2026-10-20',
    '2026-10-21',
    ['leave.startedUndecided'],
  ],
  ['a sick note for yesterday', '2026-10-20', '2026-10-21', '2026-10-21', []],
])('%s', (_name, from, sentOn, today, expected) => {
  expect(dueReminders(from, sentOn, today)).toEqual(expected);
});
