// Leave rules and input validation on the design's calendar: 20–24 Dec 2026 is a full week, 25–26 a weekend.
import { describe, expect, it } from 'vitest';
import {
  approveLeaveSchema,
  findLeavePeriodProblem,
  leaveCommentSchema,
  leaveRequestInputSchema,
  rejectLeaveSchema,
  yearOf,
} from './index.js';

const context = {
  today: '2026-12-14',
  calendar: { workingWeekdays: [0, 1, 2, 3, 4], holidays: ['2027-01-07'] },
  remainingDays: 3,
};
const input = {
  type: 'annual',
  from: '2026-12-20',
  to: '2026-12-22',
  reason: 'Family trip',
  intent: 'submit',
};
const problem = (from: string, to: string, remainingDays: number | null = 3) =>
  findLeavePeriodProblem({ from, to }, { ...context, remainingDays });
const accepts = (change: object) =>
  leaveRequestInputSchema.safeParse({ ...input, ...change }).success;

describe('findLeavePeriodProblem', () => {
  it('accepts a period that uses exactly the days left, weekends not counted', () => {
    expect(problem('2026-12-23', '2026-12-27')).toBeNull();
  });
  it('allows today but not yesterday', () => {
    expect(problem('2026-12-14', '2026-12-14')).toBeNull();
    expect(problem('2026-12-13', '2026-12-14')).toBe('LEAVE_IN_PAST');
  });
  it('refuses one day more than the balance, unless the type has no limit', () => {
    expect(problem('2026-12-20', '2026-12-23')).toBe('INSUFFICIENT_BALANCE');
    expect(problem('2026-12-20', '2026-12-23', null)).toBeNull();
  });
  it('refuses weekends and public holidays only', () => {
    expect(problem('2026-12-25', '2026-12-26')).toBe('NO_WORKING_DAYS');
    expect(problem('2027-01-07', '2027-01-09')).toBe('NO_WORKING_DAYS');
  });
});

describe('leave request input', () => {
  it('needs a reason to submit but not to save a draft', () => {
    expect(accepts({})).toBe(true);
    expect(accepts({ reason: '  a ' })).toBe(false);
    expect(accepts({ reason: '', intent: 'draft' })).toBe(true);
  });
  it('reports a missing reason next to missing dates, so the form shows both at once', () => {
    const result = leaveRequestInputSchema.safeParse({ ...input, from: '', to: '', reason: '' });
    const fields = result.error?.issues.map((issue) => issue.path[0]);
    expect(fields).toEqual(expect.arrayContaining(['from', 'reason']));
  });
  it('refuses reversed, over-long and malformed ranges', () => {
    expect(accepts({ to: '2026-12-19' })).toBe(false);
    expect(accepts({ from: '2026-01-01', to: '2027-01-01' })).toBe(true);
    expect(accepts({ from: '2026-01-01', to: '2027-01-02' })).toBe(false);
    expect(accepts({ from: '2026-02-30' })).toBe(false);
  });
  it('charges the year a period starts in', () => {
    expect(yearOf('2026-12-31')).toBe(2026);
  });
});

describe('comments', () => {
  it('are optional to approve and required to reject', () => {
    expect(approveLeaveSchema.parse({})).toEqual({ comment: '' });
    expect(rejectLeaveSchema.safeParse({ comment: '   ' }).success).toBe(false);
    expect(leaveCommentSchema.safeParse({ body: 'x'.repeat(2001) }).success).toBe(false);
  });
});
