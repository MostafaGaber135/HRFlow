// The annual-leave account across leave years. Each year adds its days; days taken are spent oldest first; days
// stay usable for `settleWithinYears` leave years (Art. 125: the employer settles the balance every three years at
// most). Older unused days are not lost: they are reported as "to settle" (taken as leave or paid) until HR records
// the settlement as a balance adjustment.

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
  /** Days that can still be taken in the current year. Never negative. */
  available: number;
  /** Unused days older than the window, waiting to be settled. */
  toSettle: number;
  /** Days taken beyond everything credited (old data or later changes); shown, never hidden. */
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
    let due = state.used;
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
    available: sum(states.filter(({ year }) => year >= oldestUsable)),
    toSettle: sum(states.filter(({ expired }) => expired)),
    overdrawn,
    years: states,
  };
}
