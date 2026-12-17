// Date field in DD/MM/YYYY order in both languages, left to right like the app's other numbers: three native
// lists (day, month, year), so typing digits and the arrow keys work everywhere. Value is "YYYY-MM-DD" or ''.
import type { IsoDate } from '@hrflow/shared';
import { CalendarDays } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { weekdayName } from '@/lib/calendar-format';
import { cn } from '@/lib/cn';
import {
  clampDate,
  daysInMonth,
  joinDate,
  splitDate,
  yearChoices,
  type DateParts,
} from '@/lib/date-parts';
import type { FieldControlProps } from './field';
import { Icon } from './icon';
import { controlClassName } from './input';

const YEARS_BACK = 60;
const YEARS_AHEAD = 2;
const BOX_CLASS =
  'flex h-10 items-center gap-1.5 px-3 focus-within:border-primary focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-ring';
const PART_CLASS =
  'cursor-pointer appearance-none rounded-sm border-0 bg-transparent p-0 min-h-6 min-w-6 text-center text-ui text-inherit outline-none focus-visible:bg-primary focus-visible:text-primary-fg';
const OPTION_CLASS = 'bg-surface text-ink';
const pad = (value: number) => String(value).padStart(2, '0');
const range = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, index) => from + index);
const MONTHS = range(1, 12);

type PartName = keyof DateParts;

/** Inside a Field it gets the Field's id and messages; alone (a filter) it is named by `label`. */
export interface DateInputProps extends Partial<FieldControlProps> {
  /** Names the three lists: "Hire date: day". */
  label: string;
  value: IsoDate;
  onChange: (value: IsoDate) => void;
  min?: IsoDate;
  max?: IsoDate;
  /** When given, a day off is named next to the weekday. */
  isWorkingDay?: (day: IsoDate) => boolean;
  disabled?: boolean;
}

interface PartProps {
  id?: string;
  name: PartName;
  label: string;
  value: number | null;
  options: readonly number[];
  text: (value: number) => string;
  onPick: (name: PartName, value: number) => void;
  disabled?: boolean;
}

function Part({ id, name, label, value, options, text, onPick, disabled }: PartProps) {
  const { t } = useTranslation();
  return (
    <select
      id={id}
      aria-label={label}
      value={value ?? ''}
      disabled={disabled}
      className={PART_CLASS}
      onChange={(event) => {
        if (event.target.value) onPick(name, Number(event.target.value));
      }}
    >
      {value === null ? (
        <option value="" className={OPTION_CLASS}>
          {t(`date.empty.${name}`)}
        </option>
      ) : null}
      {options.map((option) => (
        <option key={option} value={option} className={OPTION_CLASS}>
          {text(option)}
        </option>
      ))}
    </select>
  );
}

/** Keeps half-picked dates while the stored value stays the same, and follows outside changes. */
function useParts(value: IsoDate) {
  const [parts, setParts] = useState(() => splitDate(value));
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    setParts(splitDate(value));
  }
  return { parts, setParts, setShown };
}

function DayNote({
  day,
  isWorkingDay,
}: {
  day: IsoDate;
  isWorkingDay?: DateInputProps['isWorkingDay'];
}) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  if (!day) return null;
  const off = isWorkingDay ? !isWorkingDay(day) : false;
  return (
    <span className={cn('ms-auto truncate text-caption', off ? 'text-warning' : 'text-ink-muted')}>
      {weekdayName(day, locale)}
      {off ? ` · ${t('date.dayOff')}` : ''}
    </span>
  );
}

interface PartsProps {
  id?: string;
  label: string;
  parts: DateParts;
  years: readonly number[];
  onPick: (name: PartName, value: number) => void;
  disabled?: boolean;
}

/** "14/12/2026", left to right in both languages. */
function Parts({ id, label, parts, years, onPick, disabled }: PartsProps) {
  const { t } = useTranslation();
  const common = { onPick, disabled, text: pad };
  const nameOf = (part: PartName) => `${label}: ${t(`date.${part}`)}`;
  const days = range(1, daysInMonth(parts.year, parts.month));
  return (
    <span dir="ltr" className="inline-flex items-center tabular-nums">
      <Part {...common} id={id} name="day" label={nameOf('day')} value={parts.day} options={days} />
      /
      <Part {...common} name="month" label={nameOf('month')} value={parts.month} options={MONTHS} />
      /
      <Part
        {...common}
        name="year"
        label={nameOf('year')}
        value={parts.year}
        options={years}
        text={String}
      />
    </span>
  );
}

export function DateInput(props: DateInputProps) {
  const { id, label, value, onChange, min, max, isWorkingDay, disabled, ...aria } = props;
  const { parts, setParts, setShown } = useParts(value);
  const thisYear = new Date().getFullYear();
  const bounds = [thisYear - YEARS_BACK, thisYear + YEARS_AHEAD] as const;
  const years = yearChoices({ min, max, value: parts }, ...bounds);
  const pick = (name: PartName, picked: number) => {
    const next = { ...parts, [name]: picked };
    const day = joinDate(next);
    if (!day) {
      setParts(next);
      return;
    }
    const kept = clampDate(day, min, max);
    setParts(splitDate(kept));
    setShown(kept);
    onChange(kept);
  };
  return (
    <div
      role="group"
      aria-label={label}
      {...aria}
      className={cn(controlClassName, BOX_CLASS, disabled && 'opacity-60')}
    >
      <Parts id={id} label={label} parts={parts} years={years} onPick={pick} disabled={disabled} />
      <DayNote day={joinDate(parts)} isWorkingDay={isWorkingDay} />
      <Icon icon={CalendarDays} className="flex-none text-ink-muted" />
    </div>
  );
}
