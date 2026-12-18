// The company leave policy can be more generous than LEGAL_BASELINE but never less, in whichever direction is
// generous: more days, or a shorter notice / settlement period. Also the leave-year date arithmetic.
import { describe, expect, it } from 'vitest';
import {
  addMonths,
  ageOn,
  BELOW_LEGAL_MINIMUM,
  completedMonths,
  DEFAULT_LEAVE_POLICY,
  LEAVE_POLICY_RULES,
  leavePolicySchema,
  normalizeLeavePolicy,
  leaveYearOf,
  leaveYearRange,
  LEGAL_BASELINE,
  type LeavePolicyField,
} from './index.js';

function withValue(field: LeavePolicyField, value: number): unknown {
  const policy = structuredClone(DEFAULT_LEAVE_POLICY) as unknown as Record<
    string,
    Record<string, number> | number
  >;
  const [group, key] = field.split('.') as [string, string | undefined];
  if (key === undefined) policy[group] = value;
  else (policy[group] as Record<string, number>)[key] = value;
  return policy;
}

const messageFor = (field: LeavePolicyField, value: number) =>
  leavePolicySchema.safeParse(withValue(field, value)).error?.issues[0]?.message;

describe('leave policy', () => {
  it('starts at the legal values themselves', () => {
    expect(leavePolicySchema.parse(DEFAULT_LEAVE_POLICY)).toEqual(DEFAULT_LEAVE_POLICY);
    expect(DEFAULT_LEAVE_POLICY.annual.days).toBe(LEGAL_BASELINE.annual.days.value);
  });

  it.each(
    Object.entries(LEAVE_POLICY_RULES) as [
      LeavePolicyField,
      (typeof LEAVE_POLICY_RULES)[LeavePolicyField],
    ][],
  )('%s: refuses the step below the law and accepts the step above', (field, rule) => {
    const worse = rule.generous === 'higher' ? rule.value - 1 : rule.value + 1;
    const better = rule.generous === 'higher' ? rule.value + 1 : rule.value - 1;
    expect(messageFor(field, worse)).toBe(BELOW_LEGAL_MINIMUM);
    expect(messageFor(field, better)).toBeUndefined();
  });

  it('keeps the settlement window at least one year', () => {
    expect(leavePolicySchema.safeParse(withValue('settleWithinYears', 0)).success).toBe(false);
  });

  it('takes a leave year starting in any month', () => {
    expect(
      leavePolicySchema.safeParse({ ...DEFAULT_LEAVE_POLICY, leaveYearStartMonth: 13 }).success,
    ).toBe(false);
    expect(
      leavePolicySchema.safeParse({ ...DEFAULT_LEAVE_POLICY, leaveYearStartMonth: 7 }).success,
    ).toBe(true);
  });
});

describe('leave years and dates', () => {
  it('names a leave year after the calendar year it starts in', () => {
    expect(leaveYearOf('2026-06-30', 7)).toBe(2025);
    expect(leaveYearOf('2026-07-01', 7)).toBe(2026);
    expect(leaveYearRange(2026, 7)).toEqual({ year: 2026, start: '2026-07-01', end: '2027-06-30' });
    expect(leaveYearRange(2028, 3).end).toBe('2029-02-28');
  });

  it('adds months without spilling into the next month', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-12-20', 4)).toBe('2027-04-20');
  });

  it('counts completed months and age on the birthday itself', () => {
    expect(completedMonths('2026-01-15', '2026-07-15')).toBe(6);
    expect(completedMonths('2026-01-15', '2026-07-14')).toBe(5);
    expect(ageOn('1976-06-10', '2026-06-10')).toBe(50);
    expect(ageOn('1976-06-10', '2026-06-09')).toBe(49);
  });
});

describe('stored policies', () => {
  it('fills what is missing and lifts what a newer baseline raised', () => {
    const policy = normalizeLeavePolicy({ annual: { days: 25, seniorDays: 20 }, casual: 'x' });
    expect(policy.annual.days).toBe(25);
    expect(policy.annual.seniorDays).toBe(LEGAL_BASELINE.annual.seniorDays.value);
    expect(policy.casual).toEqual(DEFAULT_LEAVE_POLICY.casual);
  });

  it('lifts in the generous direction: a longer notice period comes down to the law', () => {
    expect(normalizeLeavePolicy({ exam: { noticeDays: 30 } }).exam.noticeDays).toBe(10);
  });

  it('falls back to the defaults for anything unreadable', () => {
    expect(normalizeLeavePolicy(null)).toEqual(DEFAULT_LEAVE_POLICY);
    expect(normalizeLeavePolicy({ leaveYearStartMonth: 40 })).toEqual(DEFAULT_LEAVE_POLICY);
  });
});
