// Payroll for the mocked API: December 2026 of Nile Tech as a draft with one of everything (a day to decide, a kept
// day, an absence, a warning, a suggestion, somebody without a salary), November approved, and Ahmed's own month.
import {
  DEFAULT_PAYROLL_SETTINGS,
  type MyMonth,
  type MyPayslips,
  type PayrollDay,
  type PayrollPeople,
  type PayrollPerson,
  type PayrollRun,
  type PayrollRunList,
  type PayrollRunPayslip,
  type Payslip,
  type PayslipLine,
} from '@hrflow/shared';
import type { Route } from '@playwright/test';
import { EMPLOYEES } from '../../../api/src/demo/data/sample-data';
import { SAMPLE_SALARIES } from '../../../api/src/demo/data/payroll-data';
import { SAMPLE_FORM_OPTIONS, sampleEmployeeId } from './employee-fixtures';

const id = (part: string, index: number) =>
  `00000000-0000-4000-${part}-${String(index).padStart(12, '0')}`;
export const DRAFT_RUN_ID = id('9000', 1);
export const APPROVED_RUN_ID = id('9000', 2);
export const PAYSLIP_ID = id('9100', 1);
const REQUEST_ID = id('9200', 1);
const POUND = 100;
const COMPANY = { ar: 'شركة النيل للحلول التقنية', en: 'Nile Tech Solutions' };

const personOf = (key: string) => {
  const person = EMPLOYEES.find((candidate) => candidate.key === key);
  if (!person) throw new Error(`No sample person ${key}`);
  const department = SAMPLE_FORM_OPTIONS.departments.find(({ name }) =>
    [name.en, name.ar].includes(person.department),
  );
  return { id: sampleEmployeeId(key), name: person.name, department: department?.name ?? null };
};

function day(date: string, change: Partial<PayrollDay>): PayrollDay {
  return {
    ...{ date, reason: 'absent', outcome: 'deducted', percent: 100, minutesLate: 0 },
    ...{ leaveType: null, request: null },
    ...change,
  };
}

const pending = { id: REQUEST_ID, code: 'R-1052', status: 'pending' as const };
const AHMED_DAYS: PayrollDay[] = [
  day('2026-12-07', {}),
  day('2026-12-14', {
    ...{ reason: 'pendingLate', outcome: 'undecided', leaveType: 'annual', request: pending },
  }),
  day('2026-12-21', {
    ...{ reason: 'pendingOnTime', outcome: 'kept', leaveType: 'annual' },
    request: { ...pending, code: 'R-1053' },
  }),
];

/** The owner chose "Don't deduct"; Ahmed sees the choice, never the reason. */
const WAIVED_DAY = day('2026-12-22', { outcome: 'waived' });

const baseLine = (salary: number): PayslipLine => ({
  kind: 'base',
  amountPiasters: salary,
  details: {
    ...{ monthlyPiasters: salary, from: '2026-12-01', to: '2026-12-31', days: 31, divisor: 31 },
  },
});
const absenceLine = (salary: number, days: number): PayslipLine => ({
  kind: 'absence',
  amountPiasters: -Math.round((salary * days) / 30),
  details: { monthlyPiasters: salary, hundredthsOfDay: days * 100, divisor: 30 },
});
const TRANSPORT: PayslipLine = {
  kind: 'allowance',
  amountPiasters: 1_000 * POUND,
  details: { ...{ monthlyPiasters: 1_000 * POUND, days: 31, divisor: 31 }, name: 'مواصلات' },
};

function payslipFor(
  key: string,
  index: number,
  { days = [], lines = [] }: { days?: PayrollDay[]; lines?: PayslipLine[] } = {},
): PayrollRunPayslip {
  const { name, department } = personOf(key);
  const salary =
    (SAMPLE_SALARIES.find((row) => row.employeeKey === key)?.salaryPounds ?? 0) * POUND;
  const deducted = days.filter(({ outcome }) => outcome === 'deducted').length;
  const all = [
    baseLine(salary),
    TRANSPORT,
    ...(deducted > 0 ? [absenceLine(salary, deducted)] : []),
    ...lines,
  ];
  const sum = (wanted: (amount: number) => boolean) =>
    all
      .map((line) => line.amountPiasters)
      .filter(wanted)
      .reduce((a, b) => a + b, 0);
  const gross = sum((amount) => amount > 0);
  const deductions = -sum((amount) => amount < 0);
  return {
    id: id('9100', index),
    userId: sampleEmployeeId(key),
    snapshot: {
      ...{ name, department, company: COMPANY, salaryPiasters: salary, days },
      ...{ employeeNumber: `EMP-000${String(index)}`, jobTitle: 'Accountant' },
      ...{ from: '2026-12-01', to: '2026-12-31', settings: DEFAULT_PAYROLL_SETTINGS },
      attendance: {
        ...{ attended: 20, late: 2, minutesLate: 35, absent: deducted, leave: 1, daysOffWorked: 0 },
      },
      deductedHundredths: deducted * 100,
      warnings: gross < deductions ? ['netBelowZero'] : [],
    },
    lines: all,
    ...{ grossPiasters: gross, deductionsPiasters: deductions },
    netPiasters: Math.max(0, gross - deductions),
    shortfallPiasters: Math.max(0, deductions - gross),
    ...{ taxPiasters: null, insurancePiasters: null, adjustments: [], waiveReasons: {} },
  };
}

const PAYSLIPS = [
  payslipFor('e1', 1, { days: AHMED_DAYS }),
  payslipFor('e2', 2),
  payslipFor('e3', 3, {
    lines: [{ kind: 'tax', amountPiasters: -90_000 * POUND, details: {} }],
  }),
];

const totalsOf = (payslips: readonly PayrollRunPayslip[]) => ({
  people: payslips.length,
  grossPiasters: payslips.reduce((sum, row) => sum + row.grossPiasters, 0),
  deductionsPiasters: payslips.reduce((sum, row) => sum + row.deductionsPiasters, 0),
  netPiasters: payslips.reduce((sum, row) => sum + row.netPiasters, 0),
});

export const DRAFT_RUN: PayrollRun = {
  ...{ id: DRAFT_RUN_ID, month: '2026-12', status: 'draft', approvedAt: null },
  ...{ calculatedAt: '2026-12-31T15:00:00Z', outdated: false, monthEnded: true },
  totals: totalsOf(PAYSLIPS),
  payslips: PAYSLIPS,
  withoutSalary: [personOf('e4')],
  suggestions: [
    {
      ...{ runId: APPROVED_RUN_ID, requestId: REQUEST_ID, requestCode: 'R-1048' },
      ...{ requestStatus: 'approved', month: '2026-11', person: personOf('e2') },
      ...{ dates: ['2026-11-09'], amountPiasters: 80_000 },
    },
  ],
};

const FINISHED = [payslipFor('e1', 1, { days: AHMED_DAYS.slice(0, 1) }), payslipFor('e2', 2)];
const APPROVED_AT = '2026-12-02T10:00:00Z';
export const APPROVED_RUN: PayrollRun = {
  ...{ ...DRAFT_RUN, id: APPROVED_RUN_ID, month: '2026-11', status: 'approved' },
  ...{ approvedAt: APPROVED_AT, calculatedAt: APPROVED_AT, suggestions: [], withoutSalary: [] },
  ...{ payslips: FINISHED, totals: totalsOf(FINISHED) },
};

const rowOf = ({ id: runId, month, status, approvedAt, totals }: PayrollRun) => ({
  ...{ id: runId, month, status, approvedAt, totals },
});
const RUNS: PayrollRunList = {
  runs: [rowOf(DRAFT_RUN), rowOf(APPROVED_RUN)],
  openMonths: ['2026-10', '2026-09'],
  startedOn: '2026-09-06',
};

const PEOPLE = EMPLOYEES.map(({ key, active }) => {
  const sample = SAMPLE_SALARIES.find((row) => row.employeeKey === key);
  return {
    ...{ ...personOf(key), active },
    salaryPiasters: sample && key !== 'e4' ? sample.salaryPounds * POUND : null,
    ...{ allowancesPiasters: 1_000 * POUND, deductionsPiasters: 0 },
  };
}) satisfies PayrollPeople;

export const AHMED_PAY: PayrollPerson = {
  ...{ ...personOf('e1'), active: true, joinedOn: '2024-03-01', leftOn: null },
  openFrom: '2026-12-01',
  salaries: [
    { startsOn: '2026-12-01', amountPiasters: 1_350_000, removable: true },
    { startsOn: '2024-03-01', amountPiasters: 1_200_000, removable: false },
  ].map((row, index) => ({ ...row, id: id('9300', index), by: personOf('e8').name })),
  items: [
    {
      ...{ id: id('9400', 1), kind: 'allowance', name: 'مواصلات', amountPiasters: 100_000 },
      ...{ startsOn: '2024-03-01', endsOn: null, removable: false },
    },
  ],
};

const [AHMED] = FINISHED;
if (!AHMED) throw new Error('Ahmed has a payslip');
const { lines, netPiasters } = AHMED;
const PAYSLIP: Payslip = {
  ...{ id: PAYSLIP_ID, month: '2026-11', status: 'approved', approvedAt: APPROVED_AT, own: true },
  ...{ snapshot: AHMED.snapshot, lines, netPiasters, shortfallPiasters: 0 },
  ...{ grossPiasters: AHMED.grossPiasters, deductionsPiasters: AHMED.deductionsPiasters },
};

function myMonth(month: string): MyMonth {
  const final = month === '2026-11';
  const { attendance } = AHMED?.snapshot ?? PAYSLIP.snapshot;
  return {
    ...{ month, firstMonth: '2026-09', currentMonth: '2026-12', final, attendance },
    start: { on: '2026-09-06', reason: 'company' },
    leave: [
      { type: 'annual', used: 8, remaining: 13, pending: 1 },
      { type: 'casual', used: 2, remaining: 5, pending: 0 },
      { type: 'sick', used: 1, remaining: null, pending: 0 },
    ],
    days: final ? PAYSLIP.snapshot.days : [...AHMED_DAYS, WAIVED_DAY],
    deductedHundredths: 100,
    payslip: final ? { id: PAYSLIP_ID, netPiasters, lines } : null,
  };
}

const PAYSLIPS_OF_AHMED: MyPayslips = [{ id: PAYSLIP_ID, month: '2026-11', netPiasters }];

function bodyOf(path: string, query: URLSearchParams, mayView: boolean): unknown {
  if (path === '/api/me/month') return myMonth(query.get('month') ?? '2026-12');
  if (path === '/api/me/payslips') return PAYSLIPS_OF_AHMED;
  if (path === `/api/payslips/${PAYSLIP_ID}`) return PAYSLIP;
  if (!mayView) return undefined;
  if (path === '/api/payroll/runs') return RUNS;
  if (path === `/api/payroll/runs/${DRAFT_RUN_ID}`) return DRAFT_RUN;
  if (path === `/api/payroll/runs/${APPROVED_RUN_ID}`) return APPROVED_RUN;
  if (path === '/api/payroll/people') return PEOPLE;
  if (path.startsWith('/api/payroll/people/')) return AHMED_PAY;
  return path === '/api/payroll/settings' ? DEFAULT_PAYROLL_SETTINGS : undefined;
}

/** Everybody's own month and payslip, and payroll itself for whoever may view it. */
export function payrollResponse(route: Route, mayView: boolean) {
  if (route.request().method() !== 'GET') return undefined;
  const { pathname, searchParams } = new URL(route.request().url());
  const body = bodyOf(pathname, searchParams, mayView);
  return body === undefined ? undefined : route.fulfill({ json: body });
}
