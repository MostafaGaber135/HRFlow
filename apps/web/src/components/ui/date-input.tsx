// Date field in DD/MM/YYYY order in both languages, left to right like the app's other numbers: three small lists
// (day, month, year) that open like the app's other lists; typing digits jumps to a match and the arrow keys move.
// Value is "YYYY-MM-DD" or ''.
import type { IsoDate } from '@hrflow/shared';
import { CalendarDays } from 'lucide-react';
import { Select as RadixSelect } from 'radix-ui';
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
import { LIST_OFFSET, listItemClassName, listPanelClassName } from './select';

const YEARS_BACK = 60;
const YEARS_AHEAD = 2;
const BOX_CLASS =
  'flex h-10 items-center gap-1.5 px-3 focus-within:border-primary focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-ring';
const PART_CLASS =
  'cursor-pointer rounded-sm border-0 bg-transparent p-0 min-h-6 min-w-6 text-center text-ui text-inherit tabular-nums outline-none focus-visible:bg-primary focus-visible:text-primary-fg data-placeholder:text-ink-muted disabled:cursor-not-allowed';
/** A short list of numbers: narrow, centred, scrolling past about eight rows. */
const LIST_CLASS = 'min-w-18 max-h-[min(288px,var(--radix-select-content-available-height))]';
const ITEM_CLASS = cn(
  listItemClassName,
  'justify-center px-2.5 tabular-nums data-[state=checked]:bg-primary data-[state=checked]:text-primary-fg',
);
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
  /** A holiday's name, shown next to the weekday and marked in the list of days. */
  holidayName?: (day: IsoDate) => string | undefined;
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
  /** Days that are holidays get a dot (and its name for screen readers). */
  marked?: (option: number) => boolean;
}

function Part(props: PartProps) {
  const { id, name, label, value, options, text, onPick, disabled, marked } = props;
  const { t } = useTranslation();
  return (
    <RadixSelect.Root
      value={value === null ? '' : String(value)}
      disabled={disabled}
      onValueChange={(picked) => {
        if (picked) onPick(name, Number(picked));
      }}
    >
      <RadixSelect.Trigger id={id} aria-label={label} className={PART_CLASS}>
        <RadixSelect.Value placeholder={t(`date.empty.${name}`)}>
          {value === null ? null : text(value)}
        </RadixSelect.Value>
      </RadixSelect.Trigger>
      <RadixSelect.Portal>
        <RadixSelect.Content
          position="popper"
          sideOffset={LIST_OFFSET}
          collisionPadding={8}
          className={cn(listPanelClassName, LIST_CLASS)}
        >
          <RadixSelect.Viewport className="p-1.5">
            {options.map((option) => (
              <RadixSelect.Item key={option} value={String(option)} className={ITEM_CLASS}>
                <RadixSelect.ItemText>{text(option)}</RadixSelect.ItemText>
                {marked?.(option) ? <HolidayDot /> : null}
              </RadixSelect.Item>
            ))}
          </RadixSelect.Viewport>
        </RadixSelect.Content>
      </RadixSelect.Portal>
    </RadixSelect.Root>
  );
}

function HolidayDot() {
  const { t } = useTranslation();
  return (
    <>
      <span aria-hidden="true" className="ms-1 size-1.5 flex-none rounded-full bg-warning" />
      <span className="sr-only">{t('date.holiday')}</span>
    </>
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
  holidayName,
}: {
  day: IsoDate;
  isWorkingDay?: DateInputProps['isWorkingDay'];
  holidayName?: DateInputProps['holidayName'];
}) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  if (!day) return null;
  const holiday = holidayName?.(day);
  const off = holiday !== undefined || (isWorkingDay ? !isWorkingDay(day) : false);
  return (
    <span className={cn('ms-auto truncate text-caption', off ? 'text-warning' : 'text-ink-muted')}>
      {weekdayName(day, locale)}
      {off ? ` · ${holiday ?? t('date.dayOff')}` : ''}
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
  holidayName?: DateInputProps['holidayName'];
}

/** "14/12/2026", left to right in both languages. */
function Parts({ id, label, parts, years, onPick, disabled, holidayName }: PartsProps) {
  const { t } = useTranslation();
  const common = { onPick, disabled, text: pad };
  const nameOf = (part: PartName) => `${label}: ${t(`date.${part}`)}`;
  const days = range(1, daysInMonth(parts.year, parts.month));
  const marked = (day: number) => {
    const date = holidayName ? joinDate({ ...parts, day }) : '';
    return date !== '' && holidayName?.(date) !== undefined;
  };
  return (
    <span dir="ltr" className="inline-flex items-center tabular-nums">
      <Part
        {...common}
        id={id}
        name="day"
        label={nameOf('day')}
        value={parts.day}
        options={days}
        marked={marked}
      />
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
  const { id, label, value, onChange, min, max, isWorkingDay, holidayName, disabled, ...aria } =
    props;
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
      <Parts
        id={id}
        label={label}
        parts={parts}
        years={years}
        onPick={pick}
        disabled={disabled}
        holidayName={holidayName}
      />
      <DayNote day={joinDate(parts)} isWorkingDay={isWorkingDay} holidayName={holidayName} />
      <Icon icon={CalendarDays} className="flex-none text-ink-muted" />
    </div>
  );
}
