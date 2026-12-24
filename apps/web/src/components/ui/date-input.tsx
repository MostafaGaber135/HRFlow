// The one date field: typed as DD/MM/YYYY in both languages, left to right like the app's other numbers, or picked
// from the calendar its button opens. Value is "YYYY-MM-DD", or '' while the text is empty, unfinished or refused:
// a date out of range is never swapped for another one, the field says what is allowed instead.
import { DEFAULT_TIME_ZONE, isoDateInTimeZone, type IsoDate } from '@hrflow/shared';
import { CalendarDays } from 'lucide-react';
import { Popover as RadixPopover } from 'radix-ui';
import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { weekdayName } from '@/lib/calendar-format';
import { cn } from '@/lib/cn';
import { clampDate } from '@/lib/date-parts';
import { dateText, parseDateText, typeDate } from '@/lib/date-text';
import { DateCalendar } from './date-calendar';
import type { FieldControlProps } from './field';
import { Icon } from './icon';
import { controlClassName } from './input';
import { LIST_OFFSET, listPanelClassName } from './select';

const BOX_CLASS =
  '@container flex h-10 coarse:h-11.5 items-center gap-1.5 ps-3 focus-within:border-primary has-[input:focus]:outline-2 has-[input:focus]:outline-offset-1 has-[input:focus]:outline-ring';
/** Wide enough for ten digits; the weekday takes what is left. */
const INPUT_CLASS =
  'h-full w-[11ch] min-w-0 shrink-0 border-0 bg-transparent p-0 text-ui text-inherit tabular-nums outline-none placeholder:text-ink-muted disabled:cursor-not-allowed rtl:text-right';

/** Inside a Field it gets the Field's id and messages; alone (a filter) it is named by `label`. */
export interface DateInputProps extends Partial<FieldControlProps> {
  label: string;
  value: IsoDate;
  onChange: (value: IsoDate) => void;
  min?: IsoDate;
  max?: IsoDate;
  /** Why a date before `min` is refused, when "choose a date from … on" does not say it. */
  tooEarly?: string;
  /** The day the calendar marks as today, when it is not Egypt's. */
  today?: IsoDate;
  /** When given, a day off is named next to the weekday. */
  isWorkingDay?: (day: IsoDate) => boolean;
  /** A holiday's name, shown next to the weekday and marked in the calendar. */
  holidayName?: (day: IsoDate) => string | undefined;
  disabled?: boolean;
}

type DateState = ReturnType<typeof useDateText>;

/** Keeps the text being typed, and follows a value set from outside (a reset, the other end of a period). */
function useDateText({ value, onChange, min, max }: DateInputProps) {
  const [text, setText] = useState(() => dateText(value));
  const [sent, setSent] = useState(value);
  const [typing, setTyping] = useState(false);
  if (value !== sent && !typing) {
    setSent(value);
    setText(dateText(value));
  }
  const send = (next: IsoDate) => {
    setSent(next);
    if (next !== value) onChange(next);
  };
  const date = parseDateText(text);
  const inRange = date !== '' && clampDate(date, min, max) === date;
  return {
    text,
    date,
    /** Said once the person has left the field, or as soon as a whole date is typed. */
    problem: text === '' || inRange ? null : date ? 'range' : typing ? null : 'invalid',
    type: (typed: string) => {
      const next = typeDate(typed, text);
      const day = parseDateText(next);
      setText(next);
      setTyping(true);
      send(clampDate(day, min, max) === day ? day : '');
    },
    leave: () => {
      setTyping(false);
      if (date) setText(dateText(date));
    },
    pick: (day: IsoDate) => {
      setTyping(false);
      setText(dateText(day));
      send(day);
    },
  } as const;
}

/** "from 14/12/2026", "up to …" or both. */
function useRangeText({ min, max }: Pick<DateInputProps, 'min' | 'max'>): string {
  const { t } = useTranslation();
  const from = `\u2066${dateText(min ?? '')}\u2069`;
  const to = `\u2066${dateText(max ?? '')}\u2069`;
  if (min && max) return t('date.between', { from, to });
  return min ? t('date.notBefore', { from }) : t('date.notAfter', { to });
}

function DayNote({ day, ...props }: { day: IsoDate } & DateInputProps) {
  const { isWorkingDay, holidayName } = props;
  const { t } = useTranslation();
  const { locale } = useLocale();
  if (!day) return null;
  const holiday = holidayName?.(day);
  const off = holiday !== undefined || (isWorkingDay ? !isWorkingDay(day) : false);
  return (
    <span
      className={cn(
        'ms-auto hidden min-w-0 truncate text-caption @min-[12.5rem]:block',
        off ? 'text-warning' : 'text-ink-muted',
      )}
    >
      {weekdayName(day, locale)}
      {off ? ` · ${holiday ?? t('date.dayOff')}` : ''}
    </span>
  );
}

/** The calendar opens on the chosen day (or today), not on its first button. */
function focusChosenDay(panel: EventTarget | null) {
  if (panel instanceof HTMLElement)
    panel.querySelector<HTMLElement>('[data-day][tabindex="0"]')?.focus();
}

function CalendarButton({ props, state }: { props: DateInputProps; state: DateState }) {
  const { label, disabled, min, max, isWorkingDay, holidayName } = props;
  const today = props.today ?? isoDateInTimeZone(new Date(), DEFAULT_TIME_ZONE);
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <RadixPopover.Root open={open} onOpenChange={setOpen}>
      <RadixPopover.Trigger
        type="button"
        disabled={disabled}
        aria-label={t('date.open', { label })}
        className="ms-auto grid h-full w-10 coarse:w-11 flex-none cursor-pointer place-items-center rounded-md border-0 bg-transparent p-0 text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed [span+&]:ms-0"
      >
        <Icon icon={CalendarDays} />
      </RadixPopover.Trigger>
      <RadixPopover.Portal>
        <RadixPopover.Content
          align="end"
          sideOffset={LIST_OFFSET}
          collisionPadding={8}
          aria-label={label}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            focusChosenDay(event.currentTarget);
          }}
          className={cn(
            listPanelClassName,
            // A short window scrolls the calendar instead of cutting off "Today".
            'max-h-(--radix-popover-content-available-height) max-w-[calc(100vw-16px)] overflow-y-auto',
          )}
        >
          <DateCalendar
            value={state.date}
            {...{ today, min, max, isWorkingDay, holidayName }}
            onPick={(day) => {
              state.pick(day);
              setOpen(false);
            }}
          />
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}

export function DateInput(props: DateInputProps) {
  const { id, label, disabled } = props;
  const { t } = useTranslation();
  const noteId = useId();
  const input = useRef<HTMLInputElement>(null);
  const state = useDateText(props);
  const allowed = useRangeText(props);
  const { min, tooEarly } = props;
  const range = tooEarly && min && state.date < min ? tooEarly : allowed;
  const { problem } = state;
  const invalid = problem !== null || props['aria-invalid'];
  const described = [props['aria-describedby'], problem ? noteId : ''].filter(Boolean).join(' ');
  return (
    <div role="group" aria-label={label} className="grid gap-1.5">
      <div
        aria-invalid={invalid ? true : undefined}
        className={cn(controlClassName, BOX_CLASS, disabled && 'opacity-60')}
        onClick={(event) => {
          if (event.target === event.currentTarget) input.current?.focus();
        }}
      >
        <input
          ref={input}
          id={id}
          type="text"
          dir="ltr"
          inputMode="numeric"
          autoComplete="off"
          placeholder={t('date.placeholder')}
          aria-label={id ? undefined : label}
          aria-invalid={invalid ? true : undefined}
          aria-required={props['aria-required']}
          aria-describedby={described || undefined}
          disabled={disabled}
          value={state.text}
          onChange={(event) => {
            state.type(event.target.value);
          }}
          onBlur={state.leave}
          className={INPUT_CLASS}
        />
        <DayNote {...props} day={state.date} />
        <CalendarButton props={props} state={state} />
      </div>
      {problem ? (
        <span id={noteId} role="alert" className="text-caption font-medium text-danger">
          {problem === 'range' ? range : t('date.invalid')}
        </span>
      ) : null}
    </div>
  );
}
