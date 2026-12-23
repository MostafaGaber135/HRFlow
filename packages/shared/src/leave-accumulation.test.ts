// The annual-leave account: oldest days spent first, a window of N leave years (Art. 125: settled every three years
// at most), older unused days reported for settlement, never silently dropped.
import { describe, expect, it } from 'vitest';
import { leaveAccount, type AccountYear } from './index.js';

const years = (...rows: [number, number, number][]): AccountYear[] =>
  rows.map(([year, credit, used]) => ({ year, credit, used }));

describe('leave account', () => {
  it('adds the years in the window and spends the oldest first', () => {
    const account = leaveAccount(
      years([2024, 21, 0], [2025, 21, 10], [2026, 21, 5]),
      2026,
      3,
      2024,
    );
    expect(account).toMatchObject({ available: 48, toSettle: 0, overdrawn: 0 });
    // 2025 spent 10 of 2024's days, 2026 spent 5 more of them.
    expect(account.years.map((year) => year.left)).toEqual([6, 21, 21]);
  });

  it('keeps unused days past the window for settlement instead of dropping them', () => {
    const account = leaveAccount(
      years([2023, 21, 0], [2024, 21, 0], [2025, 21, 0], [2026, 21, 0]),
      2026,
      3,
      2023,
    );
    expect(account).toMatchObject({ available: 63, toSettle: 21 });
    expect(account.years[0]).toMatchObject({ year: 2023, expired: true, left: 21 });
  });

  it('cannot spend days from a year already outside the window when the leave was taken', () => {
    // In 2026 with a one-year window, 2025's days are out of reach: the 2026 leave comes from 2026.
    const account = leaveAccount(years([2025, 21, 0], [2026, 21, 10]), 2026, 1, 2025);
    expect(account).toMatchObject({ available: 11, toSettle: 21 });
  });

  it('a negative adjustment (settled in cash) clears an expired year', () => {
    const account = leaveAccount(years([2023, 0, 0], [2026, 21, 0]), 2026, 3, 2023);
    expect(account.toSettle).toBe(0);
  });

  it('shows days taken beyond everything credited, as a negative balance (BUG-K1)', () => {
    const account = leaveAccount(years([2026, 5, 8]), 2026, 3, 2026);
    expect(account).toMatchObject({ available: -3, overdrawn: 3 });
  });

  it('counts days removed beyond a year\u2019s credit as owed, never as 0 (BUG-K1)', () => {
    const only = leaveAccount(years([2026, -9, 0]), 2026, 3, 2026);
    expect(only).toMatchObject({ available: -9, overdrawn: 9 });
    // Another usable year pays first.
    const paid = leaveAccount(years([2025, 21, 0], [2026, -9, 0]), 2026, 3, 2025);
    expect(paid).toMatchObject({ available: 12, overdrawn: 0 });
  });

  it('ignores years before the switch and after the current year', () => {
    const account = leaveAccount(years([2020, 99, 0], [2026, 21, 0], [2027, 21, 0]), 2026, 3, 2026);
    expect(account.available).toBe(21);
    expect(account.years.map((year) => year.year)).toEqual([2026]);
  });
});
