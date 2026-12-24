// Month calendar for picking a leave period: the first click starts it, a later day ends it. Past days,
// weekends and holidays cannot be picked; a holiday is marked with a dot and named for screen readers and on hover.
import {
  listDatesInRange,
  type IsoDate,
  type LeaveFormOptions,
  type LeaveTypeKey,
} from '@hrflow/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { WEEKDAYS_SHORT, formatIsoDate, formatMonthYear, shiftMonth } from '@/lib/calendar-format';
import { cn } from '@/lib/cn';
import type { HolidayNames } from '@/features/holidays/api/holidays-api';
import { canPickDay, pickDay, type PickedPeriod } from '../hooks/leave-period';

const MONTH_LENGTH = 7;
const DAY_CLASS =
  'h-9 coarse:h-11 cursor-pointer border-0 bg-transparent p-0 text-body-sm font-semibold text-ink enabled:hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:cursor-not-allowed disabled:text-ink-muted disabled:opacity-45';

interface RangeCalendarProps {
  type: LeaveTypeKey;
  period: PickedPeriod;
  options: LeaveFormOptions;
  onChange: (period: PickedPeriod) => void;
  holidayNames: HolidayNames;
}

function datesOfMonth(month: string): IsoDate[] {
  const nextMonth = Date.parse(`${shiftMonth(month, 1)}-01T00:00:00Z`);
  return listDatesInRange(`${month}-01`, new Date(nextMonth - 1).toISOString().slice(0, 10));
}

function MonthNav({ month, onShift }: { month: string; onShift: (step: number) => void }) {
  const { t } = useTranslation('attendance');
  const { locale } = useLocale();
  return (
    <div className="mb-2 flex items-center justify-between">
      <IconButton
        label={t('previousMonth')}
        onClick={() => {
          onShift(-1);
        }}
      >
        <Icon icon={ChevronLeft} directional />
      </IconButton>
      <b aria-live="polite">{formatMonthYear(month, locale)}</b>
      <IconButton
        label={t('nextMonth')}
        onClick={() => {
          onShift(1);
        }}
      >
        <Icon icon={ChevronRight} directional />
      </IconButton>
    </div>
  );
}

/** The day of the month, with a dot under it on a holiday. */
function DayNumber({ date, holiday }: { date: IsoDate; holiday: boolean }) {
  return (
    <span className="relative">
      {Number(date.slice(8))}
      {holiday ? (
        <span
          aria-hidden="true"
          className="absolute -bottom-1.5 left-1/2 size-1 -translate-x-1/2 rounded-full bg-warning"
        />
      ) : null}
    </span>
  );
}

function DayButton({
  date,
  type,
  period,
  options,
  onChange,
  holidayNames,
}: RangeCalendarProps & { date: IsoDate }) {
  const { locale } = useLocale();
  const selected = date === period.from || date === period.to;
  const between = date > period.from && date < period.to;
  const holiday = holidayNames.get(date)?.[locale];
  const label = formatIsoDate(date, locale);
  return (
    <button
      type="button"
      disabled={!canPickDay(date, type, options)}
      aria-pressed={selected}
      aria-label={holiday ? `${label} · ${holiday}` : label}
      title={holiday}
      onClick={() => {
        onChange(pickDay(period, date));
      }}
      className={cn(
        DAY_CLASS,
        between ? 'bg-primary-soft text-primary-soft-fg' : 'rounded-segment',
        selected && 'bg-primary text-primary-fg enabled:hover:bg-primary',
      )}
    >
      <DayNumber date={date} holiday={holiday !== undefined} />
    </button>
  );
}

function WeekdayHeads() {
  const { locale } = useLocale();
  return WEEKDAYS_SHORT[locale].map((weekday) => (
    <div
      key={weekday}
      className="py-0.5 text-center text-caption leading-[inherit] font-semibold text-ink-muted"
    >
      {weekday}
    </div>
  ));
}

export function RangeCalendar(props: RangeCalendarProps) {
  const [month, setMonth] = useState(props.options.today.slice(0, MONTH_LENGTH));
  const blanks = new Date(`${month}-01T00:00:00Z`).getUTCDay();
  return (
    <div className="rounded-lg border border-border p-3 coarse:p-0.5 coarse:max-phone:-mx-4 coarse:pb-3">
      <MonthNav
        month={month}
        onShift={(step) => {
          setMonth((current) => shiftMonth(current, step));
        }}
      />
      <div className="grid grid-cols-7 gap-0.5 coarse:gap-x-0">
        <WeekdayHeads />
        {Array.from({ length: blanks }, (_, index) => (
          <div key={`blank-${String(index)}`} />
        ))}
        {datesOfMonth(month).map((date) => (
          <DayButton key={date} {...props} date={date} />
        ))}
      </div>
    </div>
  );
}
