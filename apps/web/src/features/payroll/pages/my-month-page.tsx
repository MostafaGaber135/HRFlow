// "My month": the person's own attendance, leave and deducted days in one month, worked out as payroll does it. Until
// the month's payroll is approved it says "not final" and shows days only; then the amounts and the payslip appear.
import type { MyMonth } from '@hrflow/shared';
import { Link } from '@tanstack/react-router';
import {
  CalendarCheck,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Lock,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { DayCount } from '@/components/hr/day-count';
import { EmptyState } from '@/components/hr/empty-state';
import { KpiCard, KpiGrid, KpiGridSkeleton } from '@/components/hr/kpi-card';
import { PageHeader } from '@/components/hr/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { Note } from '@/components/ui/note';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ResponsiveTable,
  TABLE_EDGE_INSET,
  TableCell,
  TableHead,
  TableRow,
  TableWrap,
} from '@/components/ui/table';
import { formatIsoDate, formatMonthYear, shiftMonth } from '@/lib/calendar-format';
import { useMyMonth } from '../api/my-pay-api';
import { PayrollDays, useDaysText } from '../components/payroll-days';
import { PayrollLoadError } from '../components/payroll-load-error';
import { PayslipLines } from '../components/payslip-lines';

const NO_VALUE = '—';

function MonthPicker({ data, onPick }: { data: MyMonth; onPick: (month: string) => void }) {
  const { t } = useTranslation(['attendance', 'payroll']);
  const { locale } = useLocale();
  const { month, firstMonth, currentMonth, start } = data;
  const first = month <= firstMonth;
  return (
    <div className="grid justify-items-end gap-1 max-phone:justify-items-start">
      <div className="flex items-center gap-1">
        <IconButton
          label={t('previousMonth')}
          disabled={first}
          className="disabled:opacity-40"
          onClick={() => {
            onPick(shiftMonth(month, -1));
          }}
        >
          <Icon icon={ChevronLeft} directional />
        </IconButton>
        <b aria-live="polite" className="min-w-32 text-center">
          {formatMonthYear(month, locale)}
        </b>
        <IconButton
          label={t('nextMonth')}
          disabled={month >= currentMonth}
          className="disabled:opacity-40"
          onClick={() => {
            onPick(shiftMonth(month, 1));
          }}
        >
          <Icon icon={ChevronRight} directional />
        </IconButton>
      </div>
      {first ? (
        <p className="m-0 text-caption text-ink-muted">
          {t(`payroll:firstMonth.${start.reason}`, { date: formatIsoDate(start.on, locale) })}
        </p>
      ) : null}
    </div>
  );
}

function AttendanceSummary({ data }: { data: MyMonth }) {
  const { t } = useTranslation('payroll');
  const { attended, late, minutesLate, absent, leave } = data.attendance;
  return (
    <KpiGrid>
      <KpiCard tone="success" icon={CalendarCheck} label={t('attended')} value={attended} />
      <KpiCard
        tone="warning"
        icon={Clock}
        label={t('lateDays')}
        value={late}
        caption={minutesLate > 0 ? t('minutesLate', { count: minutesLate }) : undefined}
      />
      <KpiCard tone="danger" icon={X} label={t('absentDays')} value={absent} />
      <KpiCard tone="info" icon={CalendarDays} label={t('leaveDays')} value={leave} />
    </KpiGrid>
  );
}

function DeductedDays({ data }: { data: MyMonth }) {
  const { t } = useTranslation('payroll');
  const daysTextOf = useDaysText();
  const total = daysTextOf(data.deductedHundredths);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-card-title">
          {t(data.final ? 'deductedDays' : 'expectedDays')}
        </CardTitle>
        <Badge tone={data.deductedHundredths > 0 ? 'danger' : 'success'} plain>
          {data.final ? total : t('expectedTotal', { days: total })}
        </Badge>
      </CardHeader>
      {data.days.length > 0 ? (
        <CardBody className="py-2 max-phone:py-2">
          <PayrollDays days={data.days} expected={!data.final} />
        </CardBody>
      ) : (
        <EmptyState icon={CalendarCheck} title={t('noDaysTitle')} description={t('myNoDaysBody')} />
      )}
    </Card>
  );
}

function LeaveTable({ data }: { data: MyMonth }) {
  const { t } = useTranslation(['payroll', 'attendance']);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-card-title">{t('leaveThisYear')}</CardTitle>
      </CardHeader>
      <TableWrap className={TABLE_EDGE_INSET}>
        <ResponsiveTable>
          <thead>
            <TableRow>
              {(['leaveType', 'used', 'remaining', 'pending'] as const).map((head) => (
                <TableHead key={head}>{t(`leaveHeads.${head}`)}</TableHead>
              ))}
            </TableRow>
          </thead>
          <tbody>
            {data.leave.map((row) => (
              <TableRow key={row.type}>
                <TableCell card="title">
                  <b>{t(`attendance:leaveType.${row.type}`)}</b>
                </TableCell>
                <TableCell label={t('leaveHeads.used')}>{row.used}</TableCell>
                <TableCell label={t('leaveHeads.remaining')}>
                  {row.remaining === null ? NO_VALUE : <DayCount days={row.remaining} />}
                </TableCell>
                <TableCell label={t('leaveHeads.pending')}>{row.pending}</TableCell>
              </TableRow>
            ))}
          </tbody>
        </ResponsiveTable>
      </TableWrap>
    </Card>
  );
}

/** The amounts, once approved; until then a sentence that says why there are none. */
function PayPart({ data }: { data: MyMonth }) {
  const { t } = useTranslation('payroll');
  const { payslip, final } = data;
  if (!payslip)
    return (
      <Note tone="info" icon={final ? Lock : Clock}>
        {t(final ? 'finalWithoutPayslip' : 'notFinalNote')}
      </Note>
    );
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-card-title">{t('myPay')}</CardTitle>
        <Button asChild variant="outline" size="sm">
          <Link to="/payslips/$payslipId" params={{ payslipId: payslip.id }}>
            <Icon icon={FileText} />
            {t('openPayslip')}
          </Link>
        </Button>
      </CardHeader>
      <CardBody>
        <PayslipLines lines={payslip.lines} netPiasters={payslip.netPiasters} />
      </CardBody>
    </Card>
  );
}

function MonthView({ data }: { data: MyMonth }) {
  return (
    <div className="grid gap-5 max-phone:gap-3.5 [&>*]:min-w-0">
      <PayPart data={data} />
      <AttendanceSummary data={data} />
      <DeductedDays data={data} />
      <LeaveTable data={data} />
    </div>
  );
}

export function MyMonthPage({ initialMonth }: { initialMonth?: string }) {
  const { t } = useTranslation('payroll');
  const [month, setMonth] = useState(initialMonth);
  const query = useMyMonth(month);
  const { data } = query;
  return (
    <>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {t('myMonth')}
            {data ? (
              <Badge tone={data.final ? 'success' : 'warning'} icon={data.final ? Lock : Clock}>
                {t(data.final ? 'final' : 'notFinal')}
              </Badge>
            ) : null}
          </span>
        }
        subtitle={t('myMonthSubtitle')}
        action={data ? <MonthPicker data={data} onPick={setMonth} /> : undefined}
      />
      {data ? <MonthView data={data} /> : null}
      {query.isPending ? (
        <div className="grid gap-5">
          <KpiGridSkeleton />
          <Skeleton className="h-80 w-full rounded-lg" />
        </div>
      ) : null}
      {query.isError && !data ? <PayrollLoadError onRetry={() => void query.refetch()} /> : null}
    </>
  );
}
