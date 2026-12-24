// "Monthly attendance": a Sunday-first month grid coloured by day status, today outlined, month navigation
// in the header and a legend counting present, late, absent and leave days.
import type { DayStatus as ApiDayStatus, IsoDate, MonthAttendance } from '@hrflow/shared';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Send,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { WEEKDAYS_SHORT, formatIsoDate, formatMonthYear } from '@/lib/calendar-format';
import { cn } from '@/lib/cn';
import { DayStatusChip } from './day-status-chip';

const CELL_STYLE: Record<ApiDayStatus, string> = {
  present: 'bg-success-soft text-success-soft-fg',
  late: 'bg-warning-soft text-warning-soft-fg',
  absent: 'bg-danger-soft text-danger-soft-fg',
  leave: 'bg-primary-soft text-primary-soft-fg',
  holiday: 'border-dashed border-border-strong bg-transparent',
  weekend: 'border-dashed border-border bg-transparent',
  none: '',
  untracked: 'bg-transparent',
};

const CELL_ICON: Partial<Record<ApiDayStatus, LucideIcon>> = {
  present: Check,
  late: Clock,
  absent: X,
  leave: Send,
  holiday: Flag,
};

const LEGEND = ['present', 'late', 'absent', 'leave'] as const;

type Day = MonthAttendance['days'][number];

function DayCell({ day, today }: { day: Day; today: boolean }) {
  const { date, status, workedOnDayOff } = day;
  const { t } = useTranslation('attendance');
  const { locale } = useLocale();
  const icon = CELL_ICON[status];
  const words = [
    ...(status === 'none' ? [] : [t(`status.${status}`)]),
    ...(workedOnDayOff ? [t('status.workedOnDayOff')] : []),
  ];
  const label = [formatIsoDate(date, locale), ...words].join(' — ');
  return (
    <div
      role="img"
      title={label}
      aria-label={label}
      className={cn(
        'flex min-h-13.5 flex-col justify-between rounded-lg border border-transparent bg-muted px-2 py-1.5 text-body-sm font-semibold text-ink-muted max-phone:min-h-10 max-phone:px-1.5 max-phone:py-1',
        CELL_STYLE[status],
        today && 'text-ink outline-2 outline-offset-1 outline-primary',
      )}
    >
      <span>{Number(date.slice(8))}</span>
      {icon ? <Icon icon={icon} size="badge" className="self-end max-phone:size-3" /> : null}
      {status === 'untracked' ? <span className="self-end leading-none">—</span> : null}
    </div>
  );
}

interface AttendanceCalendarProps {
  month: string;
  data: MonthAttendance | undefined;
  onMonthChange: (offset: number) => void;
}

function MonthNav({ month, onMonthChange }: Omit<AttendanceCalendarProps, 'data'>) {
  const { t } = useTranslation('attendance');
  const { locale } = useLocale();
  return (
    <div className="flex items-center gap-3 max-phone:gap-1">
      <IconButton
        label={t('previousMonth')}
        onClick={() => {
          onMonthChange(-1);
        }}
      >
        <Icon icon={ChevronLeft} directional />
      </IconButton>
      <b className="min-w-27.5 max-phone:min-w-0 text-center">{formatMonthYear(month, locale)}</b>
      <IconButton
        label={t('nextMonth')}
        onClick={() => {
          onMonthChange(1);
        }}
      >
        <Icon icon={ChevronRight} directional />
      </IconButton>
    </div>
  );
}

function Legend({ days }: { days: MonthAttendance['days'] }) {
  const { t } = useTranslation('attendance');
  const count = (status: ApiDayStatus) => days.filter((day) => day.status === status).length;
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      {LEGEND.map((status) => (
        <DayStatusChip
          key={status}
          status={status}
          label={
            <>
              {t(`status.${status}`)} <b>{count(status)}</b>
            </>
          }
        />
      ))}
    </div>
  );
}

function MonthGrid({
  month,
  days,
  today,
}: {
  month: string;
  days: MonthAttendance['days'];
  today: IsoDate | undefined;
}) {
  const { locale } = useLocale();
  const firstWeekday = new Date(`${month}-01T00:00:00Z`).getUTCDay();
  return (
    <div className="grid grid-cols-7 gap-1.5" aria-busy={days.length === 0 || undefined}>
      {WEEKDAYS_SHORT[locale].map((weekday) => (
        <div
          key={weekday}
          className="py-0.5 text-center text-caption leading-[inherit] font-semibold text-ink-muted"
        >
          {weekday}
        </div>
      ))}
      {Array.from({ length: firstWeekday }, (_, index) => (
        <div key={`blank-${String(index)}`} />
      ))}
      {days.map((day) => (
        <DayCell key={day.date} day={day} today={day.date === today} />
      ))}
    </div>
  );
}

export function AttendanceCalendar({ month, data, onMonthChange }: AttendanceCalendarProps) {
  const { t } = useTranslation('attendance');
  const days = data?.month === month ? data.days : [];
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle className="text-card-title">{t('monthlyAttendance')}</CardTitle>
        <MonthNav month={month} onMonthChange={onMonthChange} />
      </CardHeader>
      <CardBody>
        <MonthGrid month={month} days={days} today={data?.today} />
        <Legend days={days} />
      </CardBody>
    </Card>
  );
}
