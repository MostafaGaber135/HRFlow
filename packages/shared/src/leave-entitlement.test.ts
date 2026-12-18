// Annual entitlement (Art. 124, pending legal review) at every boundary: 6 months, the first year, ten years of
// service (with and without earlier employers), the 50th birthday, disability and hardship work. Leave year 2026 runs
// 2026-01-01 to 2026-12-31 unless a row says otherwise.
import { describe, expect, it } from 'vitest';
import {
  annualEntitlement,
  DEFAULT_LEAVE_POLICY,
  type EntitlementPerson,
  type EntitlementTier,
  type LeavePolicy,
} from './index.js';

const person = (change: Partial<EntitlementPerson>): EntitlementPerson => ({
  joinedOn: '2020-01-01',
  birthDate: null,
  priorServiceMonths: null,
  disability: null,
  hardship: null,
  ...change,
});

interface Row {
  name: string;
  who: Partial<EntitlementPerson>;
  year?: number;
  policy?: Partial<LeavePolicy>;
  days: number;
  tier: EntitlementTier;
  prorated?: boolean;
}

const ROWS: Row[] = [
  // Not yet due: hired this year with under six months by the year's end.
  { name: '5 months by year end', who: { joinedOn: '2026-08-01' }, days: 0, tier: 'none' },
  { name: 'hired on the last day', who: { joinedOn: '2026-12-31' }, days: 0, tier: 'none' },
  { name: 'hired after the year', who: { joinedOn: '2027-01-02' }, days: 0, tier: 'none' },
  // Six months exactly is enough; prorated by completed months and rounded up.
  {
    name: '6 months exactly',
    who: { joinedOn: '2026-07-01' },
    days: 8,
    tier: 'firstYear',
    prorated: true,
  },
  { name: '6 months and a day short', who: { joinedOn: '2026-07-02' }, days: 0, tier: 'none' },
  {
    name: '11 months',
    who: { joinedOn: '2026-02-01' },
    days: 14,
    tier: 'firstYear',
    prorated: true,
  },
  // A whole first year inside the leave year: 15, not prorated.
  { name: 'a full first year', who: { joinedOn: '2026-01-01' }, days: 15, tier: 'firstYear' },
  // Reaching the second year during the leave year gives 21 for the year.
  {
    name: 'second year starts in December',
    who: { joinedOn: '2025-12-01' },
    days: 21,
    tier: 'standard',
  },
  {
    name: 'well into the second year',
    who: { joinedOn: '2024-03-15' },
    days: 21,
    tier: 'standard',
  },
  // Ten full years, counted with earlier employers.
  { name: '9 years 11 months', who: { joinedOn: '2017-02-01' }, days: 21, tier: 'standard' },
  {
    name: 'ten years exactly by year end',
    who: { joinedOn: '2017-01-01' },
    days: 30,
    tier: 'senior',
  },
  {
    name: 'ten years with an earlier employer',
    who: { joinedOn: '2022-01-01', priorServiceMonths: 60 },
    days: 30,
    tier: 'senior',
  },
  {
    name: 'one month short with an earlier employer',
    who: { joinedOn: '2022-02-01', priorServiceMonths: 60 },
    days: 21,
    tier: 'standard',
  },
  // The 50th birthday during the leave year.
  {
    name: '50th birthday on the last day',
    who: { birthDate: '1976-12-31' },
    days: 30,
    tier: 'senior',
  },
  {
    name: '50th birthday the day after',
    who: { birthDate: '1977-01-01' },
    days: 21,
    tier: 'standard',
  },
  {
    name: 'age counts in the first year too',
    who: { joinedOn: '2026-01-01', birthDate: '1970-05-05' },
    days: 30,
    tier: 'senior',
  },
  // Disability: 45, prorated in the first year like any tier.
  { name: 'disability', who: { disability: true }, days: 45, tier: 'disability' },
  {
    name: 'disability beats seniority',
    who: { disability: true, birthDate: '1960-01-01' },
    days: 45,
    tier: 'disability',
  },
  {
    name: 'disability, 6 months',
    who: { joinedOn: '2026-07-01', disability: true },
    days: 23,
    tier: 'disability',
    prorated: true,
  },
  { name: 'disability unknown', who: { disability: null }, days: 21, tier: 'standard' },
  // Hardship work: +7 in full, but nothing before anything is due.
  { name: 'hardship', who: { hardship: true }, days: 28, tier: 'standard' },
  {
    name: 'hardship and senior',
    who: { hardship: true, birthDate: '1970-01-01' },
    days: 37,
    tier: 'senior',
  },
  {
    name: 'hardship, 6 months',
    who: { joinedOn: '2026-07-01', hardship: true },
    days: 15,
    tier: 'firstYear',
    prorated: true,
  },
  {
    name: 'hardship before 6 months',
    who: { joinedOn: '2026-09-01', hardship: true },
    days: 0,
    tier: 'none',
  },
  // A more generous company policy is used as is.
  {
    name: 'generous policy',
    who: {},
    policy: { annual: { ...DEFAULT_LEAVE_POLICY.annual, days: 25 } },
    days: 25,
    tier: 'standard',
  },
  // A leave year starting in July: 2026 runs 2026-07-01 to 2027-06-30.
  {
    name: 'July leave year, 6 months by its end',
    who: { joinedOn: '2027-01-01' },
    policy: { leaveYearStartMonth: 7 },
    days: 8,
    tier: 'firstYear',
    prorated: true,
  },
  {
    name: 'July leave year, 50th birthday in June 2027',
    who: { birthDate: '1977-06-30' },
    policy: { leaveYearStartMonth: 7 },
    days: 30,
    tier: 'senior',
  },
  {
    name: 'a company that starts leave after 3 months',
    who: { joinedOn: '2026-09-01' },
    policy: { annual: { ...DEFAULT_LEAVE_POLICY.annual, minServiceMonths: 3 } },
    days: 5,
    tier: 'firstYear',
    prorated: true,
  },
];
describe('annual entitlement', () => {
  it.each(ROWS)(
    '$name: $days days',
    ({ who, year = 2026, policy, days, tier, prorated = false }) => {
      const result = annualEntitlement(person(who), { ...DEFAULT_LEAVE_POLICY, ...policy }, year);
      expect(result).toMatchObject({ days, tier, prorated });
    },
  );

  it('reports the service months it decided on', () => {
    expect(
      annualEntitlement(person({ joinedOn: '2026-07-01' }), DEFAULT_LEAVE_POLICY, 2026)
        .serviceMonths,
    ).toBe(6);
  });
});
