// The month grid behind a date field: month and year lists for a quick jump (birth dates, hire dates), arrow keys
// between days (Page Up/Down between months), days outside the allowed range off, holidays marked and named.
import { listDatesInRange, type IsoDate } from '@hrflow/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { formatIsoDate, MONTHS, shiftMonth, WEEKDAYS, WEEKDAYS_SHORT } from '@/lib/calendar-format';
import { cn } from '@/lib/cn';
import { clampDate, splitDate, yearChoices } from '@/lib/date-parts';
import { Button } from './button';
import { Icon } from './icon';
import { IconButton } from './icon-button';
import { Select } from './select';

const YEARS_BACK = 60;
const YEARS_AHEAD = 2;
const DAYS_PER_WEEK = 7;
const MONTH_LENGTH = 7;
const DAY_CLASS =
  'relative h-9 coarse:h-11 cursor-pointer rounded-segment border-0 bg-transparent p-0 text-body-sm font-medium text-ink tabular-nums enabled:hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:text-ink-muted disabled:opacity-45';

export interface DateCalendarProps {
  value: IsoDate;
  today: IsoDate;
  min?: IsoDate;
  max?: IsoDate;
  isWorkingDay?: (day: IsoDate) => boolean;
  holidayName?: (day: IsoDate) => string | undefined;
  onPick: (day: IsoDate) => void;
}

function addDays(day: IsoDate, days: number): IsoDate {
  const time = Date.parse(`${day}T00:00:00Z`) + days * 86_400_000;
  return new Date(time).toISOString().slice(0, 10);
}

/** The same day in another month, or that month's last day. */
function addMonths(day: IsoDate, months: number): IsoDate {
  const month = shiftMonth(day.slice(0, MONTH_LENGTH), months);
  const last = addDays(`${shiftMonth(month, 1)}-01`, -1);
  const same = `${month}-${day.slice(-2)}`;
  return same > last ? last : same;
}

const monthDates = (month: string) =>
  listDatesInRange(`${month}-01`, addDays(`${shiftMonth(month, 1)}-01`, -1));

interface MonthPickerProps extends Pick<DateCalendarProps, 'min' | 'max' | 'today'> {
  month: string;
  onMonth: (month: string) => void;
}

function MonthPicker({ month, onMonth, min, max, today }: MonthPickerProps) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const shown = splitDate(`${month}-01`);
  const thisYear = Number(today.slice(0, 4));
  const years = yearChoices(
    { min, max, value: shown },
    thisYear - YEARS_BACK,
    thisYear + YEARS_AHEAD,
  );
  const step = (label: string, icon: typeof ChevronLeft, by: number) => (
    <IconButton
      label={label}
      onClick={() => {
        onMonth(shiftMonth(month, by));
      }}
    >
      <Icon icon={icon} directional />
    </IconButton>
  );
  return (
    <div className="mb-2 flex items-center gap-1.5 coarse:gap-0.5">
      {step(t('date.previousMonth'), ChevronLeft, -1)}
      <Select
        aria-label={t('date.chooseMonth')}
        className="h-9 coarse:h-11 min-w-0 flex-1"
        value={month.slice(-2)}
        onValueChange={(next) => {
          onMonth(`${month.slice(0, 4)}-${next}`);
        }}
        options={MONTHS[locale].map((label, index) => ({
          value: String(index + 1).padStart(2, '0'),
          label,
        }))}
      />
      <Select
        aria-label={t('date.chooseYear')}
        className="h-9 coarse:h-11 w-22 flex-none"
        value={month.slice(0, 4)}
        onValueChange={(next) => {
          onMonth(`${next}-${month.slice(-2)}`);
        }}
        options={years.map((year) => ({ value: String(year), label: String(year) }))}
      />
      {step(t('date.nextMonth'), ChevronRight, 1)}
    </div>
  );
}

/** Where each key moves to; left and right follow the page's direction. */
function movedDay(key: string, day: IsoDate, rtl: boolean): IsoDate | undefined {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  const forward = rtl ? -1 : 1;
  const moves: Record<string, () => IsoDate> = {
    ArrowRight: () => addDays(day, forward),
    ArrowLeft: () => addDays(day, -forward),
    ArrowDown: () => addDays(day, DAYS_PER_WEEK),
    ArrowUp: () => addDays(day, -DAYS_PER_WEEK),
    Home: () => addDays(day, -weekday),
    End: () => addDays(day, DAYS_PER_WEEK - 1 - weekday),
    PageDown: () => addMonths(day, 1),
    PageUp: () => addMonths(day, -1),
  };
  return moves[key]?.();
}

interface DayProps {
  day: IsoDate;
  calendar: DateCalendarProps;
  focused: boolean;
}

function Day({ day, calendar, focused }: DayProps) {
  const { value, today, min, max, isWorkingDay, holidayName, onPick } = calendar;
  const { t } = useTranslation();
  const { locale } = useLocale();
  const holiday = holidayName?.(day);
  const off = holiday !== undefined || (isWorkingDay ? !isWorkingDay(day) : false);
  const note = off ? ` · ${holiday ?? t('date.dayOff')}` : '';
  return (
    <button
      type="button"
      data-day={day}
      tabIndex={focused ? 0 : -1}
      disabled={clampDate(day, min, max) !== day}
      aria-pressed={day === value}
      aria-current={day === today ? 'date' : undefined}
      aria-label={`${formatIsoDate(day, locale)}${note}`}
      title={holiday}
      onClick={() => {
        onPick(day);
      }}
      className={cn(
        DAY_CLASS,
        off && 'text-ink-muted',
        day === today && 'ring-1 ring-border-strong ring-inset',
        day === value && 'bg-primary text-primary-fg enabled:hover:bg-primary',
      )}
    >
      {Number(day.slice(-2))}
      {holiday ? (
        <span
          aria-hidden="true"
          className="absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-warning"
        />
      ) : null}
    </button>
  );
}

function WeekdayHeads() {
  const { locale } = useLocale();
  return WEEKDAYS_SHORT[locale].map((short, index) => (
    <span
      key={short}
      title={WEEKDAYS[locale][index]}
      className="py-1 text-center text-caption font-semibold text-ink-muted"
    >
      {short}
    </span>
  ));
}

/** The day the keyboard is on; moving past the month's edge turns the page. */
function useFocusedDay({ value, today, min, max }: DateCalendarProps) {
  const [day, setDay] = useState(() => clampDate(value || today, min, max));
  const [byKey, setByKey] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (byKey) grid.current?.querySelector<HTMLElement>(`[data-day="${day}"]`)?.focus();
  }, [day, byKey]);
  const move = (next: IsoDate, key: boolean) => {
    setByKey(key);
    setDay(clampDate(next, min, max));
  };
  return { day, grid, move };
}

export function DateCalendar(props: DateCalendarProps) {
  const { today, min, max, onPick } = props;
  const { t } = useTranslation();
  const { dir } = useLocale();
  const { day: focused, grid, move } = useFocusedDay(props);
  const month = focused.slice(0, MONTH_LENGTH);
  const onKeyDown = (event: KeyboardEvent) => {
    const next = movedDay(event.key, focused, dir === 'rtl');
    if (!next) return;
    event.preventDefault();
    move(next, true);
  };
  return (
    <div className="w-84 max-w-full p-3 coarse:p-1.5 coarse:pb-3">
      <MonthPicker
        month={month}
        min={min}
        max={max}
        today={today}
        onMonth={(next) => {
          move(addMonths(`${next}-${focused.slice(-2)}`, 0), false);
        }}
      />
      <div
        ref={grid}
        role="group"
        className="grid grid-cols-7 gap-0.5 coarse:gap-x-0"
        onKeyDown={onKeyDown}
      >
        <WeekdayHeads />
        {monthDates(month).map((day, index) => (
          <div
            key={day}
            className="grid"
            style={
              index === 0
                ? { gridColumnStart: new Date(`${day}T00:00:00Z`).getUTCDay() + 1 }
                : undefined
            }
          >
            <Day day={day} calendar={props} focused={day === focused} />
          </div>
        ))}
      </div>
      {clampDate(today, min, max) === today ? (
        <div className="mt-2 flex justify-center border-t border-border pt-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              onPick(today);
            }}
          >
            {t('date.today')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
