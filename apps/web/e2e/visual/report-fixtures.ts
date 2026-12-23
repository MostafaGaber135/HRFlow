// The prototype's report figures (HRFlowApp `repData`, all departments) in the shape of the reports API.
import {
  DEFAULT_DEPARTMENTS,
  isWorkingDay,
  listDatesInRange,
  type AttendanceReport,
} from '@hrflow/shared';
import { DEMO_TODAY } from '../../../api/src/demo/data/sample-data';
import { departmentId, prototypeHash } from './employee-fixtures';
import { LEAVE_CALENDAR } from './leave-fixtures';

const MILLISECONDS_PER_DAY = 86_400_000;
const DAYS_PER_MONTH = 30;
const ABSENT_SHARE = 0.55;
const oneDecimal = (value: number) => Math.round(value * 10) / 10;

const DEPARTMENTS = Object.keys(DEFAULT_DEPARTMENTS).map((code) => ({
  code,
  id: departmentId(code),
  name: DEFAULT_DEPARTMENTS[code] ?? { ar: code, en: code },
}));

/** The prototype lists departments in this order; its stable sort keeps it between equal counts. */
const PROTOTYPE_ORDER = ['it', 'sales', 'cs', 'ops', 'hr', 'fin'];

const sampleSummary = (
  attendanceRate: number,
  late: AttendanceReport['lateByDepartment'],
): AttendanceReport['departmentSummary'] =>
  DEPARTMENTS.map(({ id, name }, index) => ({
    department: { id, name },
    people: index + 1,
    attendanceRate,
    lateArrivals: late.find((row) => row.department?.id === id)?.count ?? 0,
    leaveDays: index,
  }));

export function sampleReport(days: number): AttendanceReport {
  const from = new Date(Date.parse(DEMO_TODAY) - (days - 1) * MILLISECONDS_PER_DAY)
    .toISOString()
    .slice(0, 10);
  const trend = listDatesInRange(from, DEMO_TODAY)
    .filter((date) => isWorkingDay(date, LEAVE_CALENDAR))
    .map((date) => ({ date, rate: oneDecimal(88 + (prototypeHash(`${date}all`) % 90) / 10) }));
  const attendanceRate = oneDecimal(
    trend.reduce((sum, point) => sum + point.rate, 0) / trend.length,
  );
  const lateByDepartment = PROTOTYPE_ORDER.flatMap((code) => {
    const department = DEPARTMENTS.find((candidate) => candidate.code === code);
    if (!department) return [];
    const count = Math.round(((3 + (prototypeHash(code) % 9)) * days) / DAYS_PER_MONTH);
    return [
      { department: { id: department.id, name: department.name }, count: Math.max(1, count) },
    ];
  }).sort((a, b) => b.count - a.count);
  return {
    scope: 'company',
    people: 13,
    from,
    to: DEMO_TODAY,
    departments: DEPARTMENTS.map(({ id, name }) => ({ id, name })),
    department: null,
    withoutDepartment: false,
    attendanceRate,
    absenceRate: oneDecimal((100 - attendanceRate) * ABSENT_SHARE),
    lateArrivals: lateByDepartment.reduce((sum, row) => sum + row.count, 0),
    averageDailyHours: oneDecimal(7.3 + (prototypeHash(`all${String(days)}`) % 6) / 10),
    daysOffWorked: 0,
    trend,
    lateByDepartment,
    departmentSummary: sampleSummary(attendanceRate, lateByDepartment),
  };
}
