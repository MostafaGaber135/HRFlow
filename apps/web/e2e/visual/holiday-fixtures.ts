// The sample company's holiday calendar, Ahmed's "My balances" page and the leave balances report, the way the API
// builds them for the seed's people on the demo morning (2026-12-14).
import {
  DEFAULT_LEAVE_POLICY,
  fixedOfficialHolidays,
  type Holiday,
  type HolidayList,
  type LeaveBalanceReport,
  type LeaveBalanceReportRow,
  type MyLeaveBalances,
} from '@hrflow/shared';
import { EMPLOYEES, USED_LEAVE_DAYS } from '../../../api/src/demo/data/sample-data';
import { SAMPLE_FORM_OPTIONS, departmentId, sampleEmployeeId } from './employee-fixtures';
import { sampleBalances } from './leave-balance-fixtures';

const DEMO_DAY = '2026-12-14';
const ANNUAL_DAYS = DEFAULT_LEAVE_POLICY.annual.days;

const holidayId = (date: string) =>
  `00000000-0000-4000-8000-${date.replaceAll('-', '').padStart(12, '0')}`;

/** The fixed official holidays of the year, as "Add Egypt's official holidays" adds them. */
export function sampleHolidays(year: number): HolidayList {
  const items: Holiday[] = fixedOfficialHolidays(year).map(({ date, nameAr, nameEn }) => ({
    id: holidayId(date),
    date,
    name: { ar: nameAr, en: nameEn },
    kind: 'official',
  }));
  return { year, items };
}

export const SAMPLE_UPCOMING_HOLIDAYS: Holiday[] = sampleHolidays(2027).items.slice(0, 3);

const AHMED = EMPLOYEES.find((person) => person.key === 'e1');
const AHMED_USED = USED_LEAVE_DAYS.e1 ?? {};
const ahmedTaken = (AHMED_USED.annual ?? 0) + (AHMED_USED.casual ?? 0);

export const AHMED_BALANCES: MyLeaveBalances = {
  today: DEMO_DAY,
  year: 2026,
  joinedOn: AHMED?.joinedOn ?? '2023-03-12',
  serviceMonths: 45,
  annualFrom: '2023-09-12',
  tier: 'standard',
  account: {
    currentYear: 2026,
    available: ANNUAL_DAYS - ahmedTaken,
    toSettle: 0,
    overdrawn: 0,
    years: [
      {
        year: 2026,
        entitlementDays: ANNUAL_DAYS,
        tier: 'standard',
        proration: null,
        carriedOverDays: 0,
        adjustedDays: 0,
        usedDays: ahmedTaken,
        leftDays: ANNUAL_DAYS - ahmedTaken,
        expired: false,
      },
    ],
  },
  notice: { annualDaysBefore: 7, casualDaysBefore: 0, sickDaysAfter: 2 },
  casual: {
    maxDaysPerYear: DEFAULT_LEAVE_POLICY.casual.maxDaysPerYear,
    maxDaysPerRequest: DEFAULT_LEAVE_POLICY.casual.maxDaysPerRequest,
    usedDays: AHMED_USED.casual ?? 0,
  },
  balances: sampleBalances(ANNUAL_DAYS, AHMED_USED).map(
    ({ type, totalDays, usedDays, remainingDays }) => ({
      type,
      totalDays,
      usedDays,
      remainingDays,
    }),
  ),
};

/** One person has days older than the settlement window, so the report shows the "to settle" mark. */
const TO_SETTLE: Record<string, number> = { e5: 4 };

function reportRow(person: (typeof EMPLOYEES)[number]): LeaveBalanceReportRow {
  const used = USED_LEAVE_DAYS[person.key] ?? {};
  const usedDays = (used.annual ?? 0) + (used.casual ?? 0);
  const department = SAMPLE_FORM_OPTIONS.departments.find(
    (candidate) => candidate.id === departmentId(person.department),
  );
  return {
    employee: { id: sampleEmployeeId(person.key), name: person.name },
    department: department ?? null,
    joinedOn: person.joinedOn,
    entitlementDays: ANNUAL_DAYS,
    proration: null,
    annualStartsOn: null,
    usedDays,
    availableDays: ANNUAL_DAYS - usedDays,
    toSettleDays: TO_SETTLE[person.key] ?? 0,
  };
}

/** The whole company for HR, or Sara's direct reports for the manager. */
export function sampleLeaveBalanceReport(scope: 'company' | 'team'): LeaveBalanceReport {
  const people = EMPLOYEES.filter(
    (person) => person.active && (scope === 'company' || person.managerKey === 'e2'),
  );
  const rows = people.map(reportRow);
  const settling = rows.filter((row) => row.toSettleDays > 0);
  return {
    scope,
    year: 2026,
    settleWithinYears: DEFAULT_LEAVE_POLICY.settleWithinYears,
    departments: SAMPLE_FORM_OPTIONS.departments,
    rows,
    totals: {
      people: rows.length,
      availableDays: rows.reduce((sum, row) => sum + row.availableDays, 0),
      toSettleDays: settling.reduce((sum, row) => sum + row.toSettleDays, 0),
      toSettlePeople: settling.length,
    },
  };
}
