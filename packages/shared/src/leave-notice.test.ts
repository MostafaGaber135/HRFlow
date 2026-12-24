// The company's notice periods: the last day on time, one day too late, and other settings.
import { describe, expect, it } from 'vitest';
import { LEAVE_TYPE_KEYS } from './domain.js';
import { earliestStart, isLateNotice, noticeDeadline } from './leave-notice.js';
import { DEFAULT_LEAVE_POLICY, normalizeLeavePolicy } from './leave-policy.js';

const policy = DEFAULT_LEAVE_POLICY;

describe('notice periods', () => {
  it.each([
    ['annual', '2026-10-20', '2026-10-13', false],
    ['annual', '2026-10-20', '2026-10-14', true],
    ['casual', '2026-10-20', '2026-10-20', false],
    ['sick', '2026-10-20', '2026-10-22', false],
    ['sick', '2026-10-20', '2026-10-23', true],
    ['unpaid', '2026-10-20', '2026-10-20', false],
    ['exam', '2026-10-20', '2026-10-19', false],
  ] as const)('%s from %s sent on %s', (type, from, sentOn, late) => {
    expect(isLateNotice(type, from, sentOn, policy)).toBe(late);
  });

  it('follow the company settings', () => {
    const notice = { annualDaysBefore: 3, casualDaysBefore: 1, sickDaysAfter: 0 };
    expect(noticeDeadline('annual', '2026-10-20', { notice })).toBe('2026-10-17');
    expect(isLateNotice('casual', '2026-10-20', '2026-10-20', { notice })).toBe(true);
    expect(isLateNotice('sick', '2026-10-20', '2026-10-21', { notice })).toBe(true);
  });

  it('start with 7 days, the same day and 2 days for a policy saved before they existed', () => {
    const { notice: _notice, ...older } = policy;
    expect(normalizeLeavePolicy(older).notice).toEqual({
      annualDaysBefore: 7,
      casualDaysBefore: 0,
      sickDaysAfter: 2,
    });
  });

  it('only sick leave may start in the past, as far back as its own period', () => {
    for (const type of LEAVE_TYPE_KEYS.filter((key) => key !== 'sick'))
      expect(earliestStart(type, '2026-10-20', policy)).toBe('2026-10-20');
    expect(earliestStart('sick', '2026-10-20', policy)).toBe('2026-10-18');
    const notice = { ...policy.notice, sickDaysAfter: 0 };
    expect(earliestStart('sick', '2026-10-20', { notice })).toBe('2026-10-20');
  });
});
