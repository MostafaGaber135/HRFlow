// Progress bar from bundle.css `bar`, used for leave balances and the daily-hours target.
// <Progress value={7} max={21} tone="primary" label="Annual leave used" />; fills from the inline start.
import { Progress as RadixProgress } from 'radix-ui';
import { cn } from '@/lib/cn';

const TONE_CLASS = {
  primary: 'bg-primary',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
} as const;
const PERCENT = 100;

interface ProgressProps {
  value: number;
  max: number;
  label: string;
  tone?: keyof typeof TONE_CLASS;
  className?: string;
}

export function Progress({ value, max, label, tone = 'primary', className }: ProgressProps) {
  const clamped = Math.min(Math.max(value, 0), max);
  const percent = max > 0 ? (clamped / max) * PERCENT : 0;
  return (
    <RadixProgress.Root
      value={clamped}
      max={max}
      aria-label={label}
      className={cn('h-2 overflow-hidden rounded-full bg-muted', className)}
    >
      <RadixProgress.Indicator
        className={cn('block h-full rounded-[inherit]', TONE_CLASS[tone])}
        style={{ width: `${String(percent)}%` }}
      />
    </RadixProgress.Root>
  );
}
