// The annual-leave account across leave years. Each year adds its days; days taken are spent oldest first; days
// stay usable for `settleWithinYears` leave years (Art. 125: the employer settles the balance every three years at
// most). Older unused days are not lost: they are reported as "to settle" (taken as leave or paid) until HR records
// the settlement as a balance adjustment.

import type { LeaveYearDays } from './leave-days.js';

/** One leave year of the account. */
export interface AccountYear {
  year: number;
  /** Days the year adds: the entitlement (or the acquired floor), carried-over days from before the switch to this
   *  account, and HR adjustments (negative when days were settled in cash or corrected). */
  credit: number;
  /** Days taken that count against the account in this year: annual and casual leave. */
  used: number;
}

export interface AccountYearState {
  year: number;
  credit: number;
  used: number;
  /** What is left of this year's credit after leave was spent oldest first. */
  left: number;
  /** Past the window: `left` can no longer be taken and must be settled. */
  expired: boolean;
}

export interface LeaveAccount {
  /** Days that can still be taken in the current year; below zero when more was taken than credited (a holiday was
   *  removed, days were corrected), so it is never shown as 0. */
  available: number;
  /** Unused days older than the window, waiting to be settled. */
  toSettle: number;
  /** Days taken beyond everything credited, already taken off `available`. */
  overdrawn: number;
  years: AccountYearState[];
}

/**
 * Walks the years from oldest to `currentYear`. Years before `firstYear` (the switch to this account) are ignored:
 * what was left of them already came into the account as carried-over days.
 */
export function leaveAccount(
  rows: readonly AccountYear[],
  currentYear: number,
  settleWithinYears: number,
  firstYear: number,
): LeaveAccount {
  const states: AccountYearState[] = rows
    .filter(({ year }) => year >= firstYear && year <= currentYear)
    .sort((a, b) => a.year - b.year)
    .map((row) => ({ ...row, left: Math.max(0, row.credit), expired: false }));
  let overdrawn = 0;
  for (const state of states) {
    const oldestUsable = state.year - settleWithinYears + 1;
    // More removed than the year had (a correction): owed like days taken, never dropped.
    let due = state.used + Math.max(0, -state.credit);
    for (const source of states) {
      if (source.year > state.year || due === 0) break;
      if (source.year < oldestUsable) continue;
      const spent = Math.min(source.left, due);
      source.left -= spent;
      due -= spent;
    }
    overdrawn += due;
  }
  const oldestUsable = currentYear - settleWithinYears + 1;
  for (const state of states) state.expired = state.year < oldestUsable && state.left > 0;
  const sum = (list: AccountYearState[]) => list.reduce((total, state) => total + state.left, 0);
  return {
    available: sum(states.filter(({ year }) => year >= oldestUsable)) - overdrawn,
    toSettle: sum(states.filter(({ expired }) => expired)),
    overdrawn,
    years: states,
  };
}

/** Everything needed to work the account out for any leave year it holds. */
export interface AnnualLedger {
  years: readonly AccountYear[];
  firstYear: number;
  settleWithinYears: number;
}

/** Days that can still be taken in leave year `year`. */
export function availableIn({ years, firstYear, settleWithinYears }: AnnualLedger, year: number) {
  return leaveAccount(years, year, settleWithinYears, firstYear).available;
}

export interface LedgerChange {
  year: number;
  before: number;
  after: number;
}

const charge = (ledger: AnnualLedger, { year, days }: LeaveYearDays): AnnualLedger => ({
  ...ledger,
  years: ledger.years.map((row) => (row.year === year ? { ...row, used: row.used + days } : row)),
});

/**
 * What taking `parts` does to each leave year, oldest first: days left of the first year are gone before the second
 * one starts, so its `before` already counts the first part.
 */
export function chargeLedger(
  ledger: AnnualLedger,
  parts: readonly LeaveYearDays[],
): LedgerChange[] {
  let current = ledger;
  return parts.map((part) => {
    const before = availableIn(current, part.year);
    current = charge(current, part);
    return { year: part.year, before, after: availableIn(current, part.year) };
  });
}

/** True when the days fit in every leave year they touch, and leave enough for what later years already hold. */
export function ledgerCovers(ledger: AnnualLedger, parts: readonly LeaveYearDays[]): boolean {
  if (chargeLedger(ledger, parts).some(({ after }) => after < 0)) return false;
  const last = Math.max(...ledger.years.map(({ year }) => year));
  return availableIn(parts.reduce(charge, ledger), last) >= 0;
}
