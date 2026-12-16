// 12-hour time field in the page's language: 09:00 ص in Arabic, 09:00 AM in English, always Western digits. The
// browser's own time input follows the device language instead. Value and onChange use "HH:MM" (24-hour).
import { Clock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { joinTime, splitTime, type DayHalf, type TimeParts } from '@/lib/time-parts';
import type { FieldControlProps } from './field';
import { Icon } from './icon';
import { controlClassName } from './input';

const twoDigits = (value: number) => String(value).padStart(2, '0');
const HOURS = Array.from({ length: 12 }, (_, index) => index + 1);
const MINUTES = Array.from({ length: 60 }, (_, index) => index);
const HALVES: readonly DayHalf[] = ['am', 'pm'];
const BOX_CLASS =
  'flex h-10 items-center gap-1.5 px-3 focus-within:border-primary focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-ring';
const PART_CLASS =
  'cursor-pointer appearance-none rounded-sm border-0 bg-transparent p-0 min-h-6 min-w-6 text-center text-ui text-inherit outline-none focus-visible:bg-primary focus-visible:text-primary-fg';
/** The open list is drawn by the system, which needs the surface colours spelled out. */
const OPTION_CLASS = 'bg-surface text-ink';

interface TimeInputProps extends FieldControlProps {
  /** Names the three parts: "Start time: hour". */
  label: string;
  value: string;
  onChange: (value: string) => void;
}

interface PartProps<Value extends number | string> {
  id?: string;
  label: string;
  value: Value;
  options: readonly Value[];
  text: (value: Value) => string;
  onPick: (value: Value) => void;
}

function Part<Value extends number | string>(props: PartProps<Value>) {
  const { id, label, value, options, text, onPick } = props;
  return (
    <select
      id={id}
      aria-label={label}
      value={value}
      className={PART_CLASS}
      onChange={(event) => {
        const picked = options[event.target.selectedIndex];
        if (picked !== undefined) onPick(picked);
      }}
    >
      {options.map((option) => (
        <option key={option} value={option} className={OPTION_CLASS}>
          {text(option)}
        </option>
      ))}
    </select>
  );
}

interface PartsProps {
  id: string;
  parts: TimeParts;
  nameOf: (part: 'hour' | 'minute' | 'half') => string;
  change: (next: Partial<TimeParts>) => void;
}

/** "09:00", left to right in both languages. */
function Digits({ id, parts, nameOf, change }: PartsProps) {
  return (
    <span dir="ltr" className="inline-flex items-center tabular-nums">
      <Part
        id={id}
        label={nameOf('hour')}
        value={parts.hour}
        options={HOURS}
        text={twoDigits}
        onPick={(hour) => {
          change({ hour });
        }}
      />
      :
      <Part
        label={nameOf('minute')}
        value={parts.minute}
        options={MINUTES}
        text={twoDigits}
        onPick={(minute) => {
          change({ minute });
        }}
      />
    </span>
  );
}

export function TimeInput({ id, label, value, onChange, ...aria }: TimeInputProps) {
  const { t } = useTranslation();
  const parts = splitTime(value);
  const nameOf: PartsProps['nameOf'] = (part) => `${label}: ${t(`time.${part}`)}`;
  const change: PartsProps['change'] = (next) => {
    onChange(joinTime({ ...parts, ...next }));
  };
  return (
    <div role="group" aria-label={label} {...aria} className={cn(controlClassName, BOX_CLASS)}>
      <Digits id={id} parts={parts} nameOf={nameOf} change={change} />
      <Part
        label={nameOf('half')}
        value={parts.half}
        options={HALVES}
        text={(half) => t(`time.${half}`)}
        onPick={(half) => {
          change({ half });
        }}
      />
      <Icon icon={Clock} className="ms-auto text-ink-muted" />
    </div>
  );
}
