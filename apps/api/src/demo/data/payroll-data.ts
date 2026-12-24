// Made-up salaries of the sample people, in pounds a month; no real person is behind any of them. The inactive one has
// none.
import type { Bilingual } from '@hrflow/shared';

export interface SampleSalary {
  employeeKey: string;
  salaryPounds: number;
  /** A rise from the first of a month, so the history shows something. */
  raise?: { startsOn: string; salaryPounds: number };
  transportPounds?: number;
}

export const SAMPLE_SALARIES: readonly SampleSalary[] = [
  { employeeKey: 'e1', salaryPounds: 14_000, transportPounds: 1_000 },
  {
    employeeKey: 'e2',
    salaryPounds: 26_000,
    raise: { startsOn: '2026-07-01', salaryPounds: 29_500 },
    transportPounds: 1_500,
  },
  { employeeKey: 'e3', salaryPounds: 15_500, transportPounds: 1_000 },
  { employeeKey: 'e4', salaryPounds: 13_200 },
  { employeeKey: 'e5', salaryPounds: 11_800, transportPounds: 800 },
  { employeeKey: 'e6', salaryPounds: 12_600, transportPounds: 800 },
  { employeeKey: 'e7', salaryPounds: 27_000, transportPounds: 1_500 },
  { employeeKey: 'e8', salaryPounds: 38_000, transportPounds: 2_000 },
  { employeeKey: 'e9', salaryPounds: 10_900 },
  {
    employeeKey: 'e10',
    salaryPounds: 16_000,
    raise: { startsOn: '2026-10-01', salaryPounds: 17_250 },
  },
  { employeeKey: 'e11', salaryPounds: 12_400, transportPounds: 800 },
  { employeeKey: 'e12', salaryPounds: 11_500 },
];

export const TRANSPORT: Bilingual = { ar: 'بدل مواصلات', en: 'Transport allowance' };
