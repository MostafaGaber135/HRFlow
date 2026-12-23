// The team attendance table from the prototype's `teamBody`: person (avatar, name, role), department, status
// badge, check-in, check-out and hours; plus skeleton, error and "no results" states and the footer.
import type { TeamAttendance, TeamAttendanceRow } from '@hrflow/shared';
import { RotateCw, Search, TriangleAlert, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { AttendanceBadge } from '@/components/hr/attendance-badge';
import { EmptyState } from '@/components/hr/empty-state';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import {
  ResponsiveTable,
  TableCell,
  TableHead,
  TableRow,
  TableSkeletonRow,
  TableWrap,
  TABLE_EDGE_INSET,
} from '@/components/ui/table';
import { formatDuration, formatIsoDate } from '@/lib/calendar-format';
import { formatTime } from '@/lib/format';

const LOADING_ROWS = 6;
/** Name bars of 110, 130 and 150px, then the prototype's 80/60/70/60/50px bars. */
const NAME_BAR_WIDTHS = ['w-27.5', 'w-32.5', 'w-37.5'] as const;
const OTHER_BARS = ['w-20', 'w-15', 'w-17.5', 'w-15', 'w-12.5'] as const;
const NO_VALUE = '—';

function TableHeader() {
  const { t } = useTranslation('team');
  return (
    <thead>
      <TableRow>
        <TableHead>{t('columnEmployee')}</TableHead>
        <TableHead>{t('columnDepartment')}</TableHead>
        <TableHead>{t('columnStatus')}</TableHead>
        <TableHead>{t('columnCheckIn')}</TableHead>
        <TableHead>{t('columnCheckOut')}</TableHead>
        <TableHead>{t('columnHours')}</TableHead>
      </TableRow>
    </thead>
  );
}

/** Working on a holiday is kept for payroll (Art. 129): it shows next to the status, never as lateness. */
function StatusCell({ row }: { row: TeamAttendanceRow }) {
  const { t } = useTranslation('team');
  const status =
    row.status === 'holiday' ? (
      <Badge>{t('holiday')}</Badge>
    ) : (
      <AttendanceBadge status={row.status} />
    );
  if (!row.workedOnHoliday) return status;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {status}
      <Badge tone="info">{t('workedOnHoliday')}</Badge>
    </span>
  );
}

function TeamRow({ row }: { row: TeamAttendanceRow }) {
  const { t } = useTranslation('team');
  const { locale } = useLocale();
  const name = row.employee.name[locale];
  const time = (instant: string | null) =>
    instant ? formatTime(new Date(instant), locale) : NO_VALUE;
  return (
    <TableRow>
      <TableCell card="title">
        <span className="flex items-center gap-2.5">
          <Avatar name={name} seed={row.employee.id} size="md" />
          <span className="grid leading-[1.35]">
            <b>{name}</b>
            <small className="text-(length:--text-caption) text-ink-muted">
              {row.employee.role.name[locale]}
            </small>
          </span>
        </span>
      </TableCell>
      <TableCell label={t('columnDepartment')}>
        {row.employee.department?.name[locale] ?? NO_VALUE}
      </TableCell>
      <TableCell label={t('columnStatus')}>
        <StatusCell row={row} />
      </TableCell>
      <TableCell label={t('columnCheckIn')}>{time(row.checkInAt)}</TableCell>
      <TableCell label={t('columnCheckOut')}>{time(row.checkOutAt)}</TableCell>
      <TableCell label={t('columnHours')}>
        {row.workedMinutes === null ? NO_VALUE : formatDuration(row.workedMinutes, locale)}
      </TableCell>
    </TableRow>
  );
}

export function TeamSkeleton() {
  return (
    <TableWrap aria-busy="true" className={TABLE_EDGE_INSET}>
      <ResponsiveTable>
        <TableHeader />
        <tbody>
          {Array.from({ length: LOADING_ROWS }, (_, index) => (
            <TableSkeletonRow
              key={index}
              columns={[
                {
                  barClassName: NAME_BAR_WIDTHS[index % NAME_BAR_WIDTHS.length] ?? 'w-27.5',
                  withAvatar: true,
                },
                ...OTHER_BARS.map((barClassName) => ({ barClassName })),
              ]}
            />
          ))}
        </tbody>
      </ResponsiveTable>
    </TableWrap>
  );
}

export function TeamError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation('team');
  return (
    <EmptyState
      tone="error"
      icon={TriangleAlert}
      title={t('errorTitle')}
      description={t('errorBody')}
      action={
        <Button variant="outline" size="sm" onClick={onRetry}>
          <Icon icon={RotateCw} />
          {t('retry')}
        </Button>
      }
    />
  );
}

export function TeamEmpty({ onClear }: { onClear: () => void }) {
  const { t } = useTranslation('team');
  return (
    <EmptyState
      icon={Search}
      title={t('emptyTitle')}
      description={t('emptyBody')}
      action={
        <Button variant="outline" size="sm" onClick={onClear}>
          {t('clearFilters')}
        </Button>
      }
    />
  );
}

/** The table is empty because the scope is: no filter would help. */
export function TeamNoReports() {
  const { t } = useTranslation('team');
  return <EmptyState icon={Users} title={t('noReportsTitle')} description={t('noReportsBody')} />;
}

export function TeamTable({ data }: { data: TeamAttendance }) {
  const { t } = useTranslation('team');
  const { locale } = useLocale();
  return (
    <>
      <TableWrap className={TABLE_EDGE_INSET}>
        <ResponsiveTable>
          <TableHeader />
          <tbody>
            {data.items.map((row) => (
              <TeamRow key={row.employee.id} row={row} />
            ))}
          </tbody>
        </ResponsiveTable>
      </TableWrap>
      <div className="flex items-center gap-2 border-t border-border px-5 py-3 text-body-sm text-ink-muted">
        {t('footer', { count: data.items.length, date: formatIsoDate(data.date, locale) })}
      </div>
    </>
  );
}
