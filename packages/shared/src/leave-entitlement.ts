// Annual leave a person is entitled to in one leave year under the company policy (Art. 124 as minimum).
// Pending legal review: the readings below are the ones most generous to the worker, listed in docs/LEAVE-LAW.md.
// - The tier is decided on the leave year's last day: whoever reaches the second year, ten years of service or the
//   50th birthday during the leave year gets that tier for the whole year.
// - In the leave year the person was hired, nothing is due before six months of service (or the company's
//   shorter wait); between six and twelve
//   months the tier's days are prorated by completed months and rounded up.
// - The hardship days (+7) are added in full once anything is due.
import { LEGAL_BASELINE } from './legal-baseline.js';
import type { LeavePolicy } from './leave-policy.js';
import { addDays, ageOn, completedMonths, leaveYearRange } from './leave-year.js';
import type { IsoDate } from './working-days.js';

const MONTHS_PER_YEAR = 12;

/** What the engine needs about a person; every sensitive field may be unknown (null). */
export interface EntitlementPerson {
  joinedOn: IsoDate;
  birthDate: IsoDate | null;
  /** Months of service with earlier employers, which count toward the ten years (Art. 124). */
  priorServiceMonths: number | null;
  /** Persons with disabilities and persons of short stature (Art. 124). */
  disability: boolean | null;
  /** Hazardous, unhealthy or remote work, as set by ministerial decision. */
  hardship: boolean | null;
}

export type EntitlementTier = 'none' | 'firstYear' | 'standard' | 'senior' | 'disability';

export interface AnnualEntitlement {
  days: number;
  tier: EntitlementTier;
  /** The tier's days for a whole year, before any proration. */
  tierDays: number;
  /** True when first-year days were prorated: tierDays × serviceMonths ÷ 12, rounded up. */
  prorated: boolean;
  /** The hardship days included in `days`. */
  hardshipDays: number;
  /** Months of service with this employer by the end of the leave year. */
  serviceMonths: number;
}

interface Tier {
  tier: EntitlementTier;
  days: number;
}

/** The most generous tier the person qualifies for on the leave year's last day. */
function bestTier(
  person: EntitlementPerson,
  policy: LeavePolicy,
  end: IsoDate,
  months: number,
): Tier {
  const { annual } = policy;
  const legal = LEGAL_BASELINE.annual;
  const totalYears = (months + (person.priorServiceMonths ?? 0)) / MONTHS_PER_YEAR;
  const senior =
    totalYears >= legal.seniorServiceYears.value ||
    (person.birthDate !== null && ageOn(person.birthDate, end) >= legal.seniorAge.value);
  const candidates: Tier[] = [
    {
      tier: months > MONTHS_PER_YEAR ? 'standard' : 'firstYear',
      days: months > MONTHS_PER_YEAR ? annual.days : annual.firstYearDays,
    },
    ...(senior ? [{ tier: 'senior' as const, days: annual.seniorDays }] : []),
    ...(person.disability ? [{ tier: 'disability' as const, days: annual.disabilityDays }] : []),
  ];
  return candidates.reduce((best, next) => (next.days > best.days ? next : best));
}

export function annualEntitlement(
  person: EntitlementPerson,
  policy: LeavePolicy,
  leaveYear: number,
): AnnualEntitlement {
  const range = leaveYearRange(leaveYear, policy.leaveYearStartMonth);
  const months = completedMonths(person.joinedOn, addDays(range.end, 1));
  const none = {
    days: 0,
    tier: 'none' as const,
    tierDays: 0,
    prorated: false,
    hardshipDays: 0,
    serviceMonths: months,
  };
  if (person.joinedOn > range.end) return none;
  const hiredThisYear = person.joinedOn >= range.start;
  if (hiredThisYear && months < policy.annual.minServiceMonths) return none;
  const { tier, days: tierDays } = bestTier(person, policy, range.end, months);
  const prorated = hiredThisYear && months < MONTHS_PER_YEAR;
  const base = prorated ? Math.ceil((tierDays * months) / MONTHS_PER_YEAR) : tierDays;
  const hardshipDays = person.hardship ? policy.annual.hardshipExtraDays : 0;
  return {
    days: base + hardshipDays,
    tier,
    tierDays,
    prorated,
    hardshipDays,
    serviceMonths: months,
  };
}
