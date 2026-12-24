// What still stands between a run and its approval, for the buttons and the notes above the table.
import type { PayrollRun } from '@hrflow/shared';

export function undecidedDays({ payslips }: Pick<PayrollRun, 'payslips'>): number {
  return payslips
    .flatMap(({ snapshot }) => snapshot.days)
    .filter(({ outcome }) => outcome === 'undecided').length;
}

export type RunNote = 'outdated' | 'undecided' | 'monthOpen' | 'withoutSalary' | 'locked';

export function runNotes(run: PayrollRun): RunNote[] {
  if (run.status === 'approved') return ['locked'];
  return [
    ...(run.outdated ? ['outdated' as const] : []),
    ...(undecidedDays(run) > 0 ? ['undecided' as const] : []),
    ...(run.monthEnded ? [] : ['monthOpen' as const]),
    ...(run.withoutSalary.length > 0 ? ['withoutSalary' as const] : []),
  ];
}
