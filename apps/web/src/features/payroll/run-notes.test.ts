// What a run says before its approval: every reason it cannot go on, and only "locked" once approved.
import type { PayrollRun } from '@hrflow/shared';
import { describe, expect, it } from 'vitest';
import { runNotes, undecidedDays } from './run-notes';

const day = (outcome: string) => ({ outcome });
const run = (change: object) =>
  ({
    ...{ status: 'draft', outdated: false, monthEnded: true, withoutSalary: [] },
    payslips: [{ snapshot: { days: [day('deducted'), day('kept')] } }],
    ...change,
  }) as unknown as PayrollRun;

describe('runNotes', () => {
  it('has nothing to say about a run that is ready', () => {
    expect(runNotes(run({}))).toEqual([]);
  });

  it('counts the days still to decide over everybody', () => {
    const payslips = [
      { snapshot: { days: [day('undecided'), day('kept')] } },
      { snapshot: { days: [day('undecided')] } },
    ];
    expect(undecidedDays(run({ payslips }))).toBe(2);
    expect(runNotes(run({ payslips }))).toEqual(['undecided']);
  });

  it('lists every reason at once', () => {
    expect(
      runNotes(run({ outdated: true, monthEnded: false, withoutSalary: [{ id: 'x' }] })),
    ).toEqual(['outdated', 'monthOpen', 'withoutSalary']);
  });

  it('only says an approved run is locked', () => {
    expect(runNotes(run({ status: 'approved', outdated: true }))).toEqual(['locked']);
  });
});
