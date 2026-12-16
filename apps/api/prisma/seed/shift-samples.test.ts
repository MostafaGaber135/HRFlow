import { countWorkingDays, isWorkingDay } from '@hrflow/shared';
import { describe, expect, it } from 'vitest';
import { LEAVE_REQUESTS } from './sample-data.js';
import { shiftRequests } from './shift-samples.js';

const CALENDAR = { workingWeekdays: [0, 1, 2, 3, 4], holidays: [] };
const CALENDARS = { original: CALENDAR, current: CALENDAR };

describe('shiftRequests', () => {
  it('changes nothing on the demo morning itself', () => {
    const now = { date: '2026-12-14', dateTime: '2026-12-14 08:52' };
    expect(shiftRequests(LEAVE_REQUESTS, now, CALENDARS)).toEqual(LEAVE_REQUESTS);
  });

  it.each(['2026-12-16', '2026-12-18', '2027-02-27'])(
    'keeps lengths, working days and order of events on %s',
    (date) => {
      const now = { date, dateTime: `${date} 07:30` };
      const shifted = shiftRequests(LEAVE_REQUESTS, now, CALENDARS);
      for (const [index, request] of shifted.entries()) {
        const original = LEAVE_REQUESTS[index];
        expect(isWorkingDay(request.from, CALENDAR)).toBe(true);
        expect(isWorkingDay(request.to, CALENDAR)).toBe(true);
        expect(countWorkingDays(request.from, request.to, CALENDAR)).toBe(
          countWorkingDays(original?.from ?? '', original?.to ?? '', CALENDAR),
        );
        const moments = request.audit.map((entry) => entry.at);
        expect(moments).toEqual([...moments].sort());
        expect(moments.every((at) => at <= now.dateTime)).toBe(true);
      }
    },
  );
});
