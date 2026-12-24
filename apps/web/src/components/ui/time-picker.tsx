// 12-hour time in the page's language: "09:00 ص" in Arabic, "09:00 AM" in English, Western digits, the same in the
// field and in its list. Type a time ("9:30 م", "21:30") or open the list with the clock button (or Alt+Down): hour,
// minute in 5-minute steps and AM/PM columns, each a listbox where the arrow keys move the choice, Home/End jump,
// Enter or Escape close. Opens 6px below the field, upwards when there is no room. Value and onChange are "HH:MM".
import { Clock } from 'lucide-react';
import { Popover as RadixPopover } from 'radix-ui';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { joinTime, parseTime, splitTime, type DayHalf, type TimeParts } from '@/lib/time-parts';
import type { FieldControlProps } from './field';
import { controlClassName } from './input';
import { LIST_OFFSET, listPanelClassName } from './select';

const MINUTE_STEP = 5;
const HOURS = Array.from({ length: 12 }, (_, index) => index + 1);
const STEPPED_MINUTES = Array.from({ length: 60 / MINUTE_STEP }, (_, index) => index * MINUTE_STEP);
const HALVES: readonly DayHalf[] = ['am', 'pm'];
const BOX_CLASS =
  'flex h-10 coarse:h-11.5 items-center gap-1.5 ps-3 pe-1 focus-within:border-primary focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-ring';
const twoDigits = (value: number) => String(value).padStart(2, '0');

/** The 5-minute steps, plus a typed minute between them so it stays visible and picked. */
export function minuteChoices(minute: number): number[] {
  if (STEPPED_MINUTES.includes(minute)) return STEPPED_MINUTES;
  return [...STEPPED_MINUTES, minute].sort((a, b) => a - b);
}

/** "09:00 ص" or "09:00 AM". */
export function useTimeText() {
  const { t } = useTranslation();
  return (time: string) => {
    const { hour, minute, half } = splitTime(time);
    return `${twoDigits(hour)}:${twoDigits(minute)} ${t(`time.${half}`)}`;
  };
}

interface ColumnProps<Value extends number | string> {
  label: string;
  value: Value;
  options: readonly Value[];
  text: (value: Value) => string;
  onPick: (value: Value) => void;
  onDone: () => void;
}

function columnKeys<Value extends number | string>(props: ColumnProps<Value>) {
  const { value, options, onPick, onDone } = props;
  const at = Math.max(0, options.indexOf(value));
  const go = (index: number) => {
    const next = options[(index + options.length) % options.length];
    if (next !== undefined) onPick(next);
  };
  const keys: Record<string, () => void> = {
    ArrowDown: () => {
      go(at + 1);
    },
    ArrowUp: () => {
      go(at - 1);
    },
    Home: () => {
      go(0);
    },
    End: () => {
      go(options.length - 1);
    },
    Enter: onDone,
    ' ': onDone,
  };
  return (event: KeyboardEvent<HTMLUListElement>) => {
    const action = keys[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  };
}

/** One column: a listbox whose choice follows the arrow keys. */
function Column<Value extends number | string>(props: ColumnProps<Value>) {
  const { label, value, options, text, onPick } = props;
  const id = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const optionId = (option: Value) => `${id}-${String(option)}`;
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [value]);
  return (
    <ul
      ref={listRef}
      role="listbox"
      tabIndex={0}
      aria-label={label}
      aria-activedescendant={optionId(value)}
      onKeyDown={columnKeys(props)}
      className="m-0 flex max-h-[min(224px,var(--radix-popover-content-available-height))] w-16 list-none flex-col gap-0.5 overflow-y-auto p-1.5 outline-none focus-visible:bg-muted/60 [scrollbar-width:thin]"
    >
      {options.map((option) => (
        <li
          key={option}
          id={optionId(option)}
          role="option"
          aria-selected={option === value}
          onClick={() => {
            onPick(option);
          }}
          className={cn(
            'flex min-h-9 coarse:min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-body-sm text-ink tabular-nums select-none hover:bg-muted',
            'aria-selected:bg-primary aria-selected:font-medium aria-selected:text-primary-fg',
          )}
        >
          {text(option)}
        </li>
      ))}
    </ul>
  );
}

interface ColumnsProps {
  label: string;
  parts: TimeParts;
  change: (next: Partial<TimeParts>) => void;
  onDone: () => void;
}

/** Hour, minute, AM/PM, left to right in both languages, as the field writes them. */
function Columns({ label, parts, change, onDone }: ColumnsProps) {
  const { t } = useTranslation();
  const nameOf = (part: 'hour' | 'minute' | 'half') => `${label}: ${t(`time.${part}`)}`;
  return (
    <div dir="ltr" className="flex divide-x divide-border">
      <Column
        label={nameOf('hour')}
        value={parts.hour}
        options={HOURS}
        text={twoDigits}
        onPick={(hour) => {
          change({ hour });
        }}
        onDone={onDone}
      />
      <Column
        label={nameOf('minute')}
        value={parts.minute}
        options={minuteChoices(parts.minute)}
        text={twoDigits}
        onPick={(minute) => {
          change({ minute });
        }}
        onDone={onDone}
      />
      <Column
        label={nameOf('half')}
        value={parts.half}
        options={HALVES}
        text={(half) => t(`time.${half}`)}
        onPick={(half) => {
          change({ half });
        }}
        onDone={onDone}
      />
    </div>
  );
}

interface TimePickerProps extends Partial<FieldControlProps> {
  /** Names the field's parts: "Start time: hour". */
  label: string;
  value: string;
  onChange: (value: string) => void;
}

/** What is typed, read when the field is left or Enter is pressed; something unreadable puts the time back. */
function useTypedTime(value: string, onChange: (value: string) => void) {
  const format = useTimeText();
  const [draft, setDraft] = useState<string | null>(null);
  return {
    text: draft ?? format(value),
    type: setDraft,
    commit: () => {
      if (draft === null) return;
      const time = parseTime(draft);
      if (time) onChange(time);
      setDraft(null);
    },
  };
}

interface TimeFieldProps extends TimePickerProps {
  openList: () => void;
}

function TimeField({ id, label, value, onChange, openList, ...aria }: TimeFieldProps) {
  const typed = useTypedTime(value, onChange);
  return (
    <input
      id={id}
      {...aria}
      type="text"
      dir="ltr"
      inputMode="text"
      autoComplete="off"
      spellCheck={false}
      value={typed.text}
      aria-label={id ? undefined : label}
      className="h-full w-0 min-w-0 flex-1 border-0 bg-transparent p-0 text-ui text-inherit tabular-nums outline-none"
      onChange={(event) => {
        typed.type(event.target.value);
      }}
      onBlur={typed.commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') typed.commit();
        if (event.key === 'ArrowDown' && event.altKey) {
          event.preventDefault();
          typed.commit();
          openList();
        }
      }}
    />
  );
}

/** The open list; focus starts on the hour column. */
function TimeList({ label, parts, change, onDone }: ColumnsProps) {
  const panel = useRef<HTMLDivElement>(null);
  return (
    <RadixPopover.Portal>
      <RadixPopover.Content
        ref={panel}
        side="bottom"
        align="start"
        sideOffset={LIST_OFFSET}
        collisionPadding={8}
        aria-label={label}
        className={listPanelClassName}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          panel.current?.querySelector<HTMLElement>('[role="listbox"]')?.focus();
        }}
      >
        <Columns label={label} parts={parts} change={change} onDone={onDone} />
      </RadixPopover.Content>
    </RadixPopover.Portal>
  );
}

export function TimePicker(props: TimePickerProps) {
  const { t } = useTranslation();
  const { label, value, onChange } = props;
  const [open, setOpen] = useState(false);
  const parts = splitTime(value);
  return (
    <RadixPopover.Root open={open} onOpenChange={setOpen}>
      <RadixPopover.Anchor asChild>
        <div className={cn(controlClassName, BOX_CLASS)}>
          <TimeField
            {...props}
            openList={() => {
              setOpen(true);
            }}
          />
          <RadixPopover.Trigger
            type="button"
            aria-label={`${t('time.choose')}: ${label}`}
            className="tap grid size-8 cursor-pointer place-items-center rounded-md text-ink-muted hover:bg-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-ring data-[state=open]:text-primary"
          >
            <Clock aria-hidden="true" className="size-4" />
          </RadixPopover.Trigger>
        </div>
      </RadixPopover.Anchor>
      <TimeList
        label={label}
        parts={parts}
        change={(next) => {
          onChange(joinTime({ ...parts, ...next }));
        }}
        onDone={() => {
          setOpen(false);
        }}
      />
    </RadixPopover.Root>
  );
}
