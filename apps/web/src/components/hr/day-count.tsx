// A number of leave days that may be below zero: shown in red with its minus sign on the left in both languages,
// never as 0. <DayCount days={-3} />.
import { cn } from '@/lib/cn';

export function DayCount({ days, className }: { days: number; className?: string }) {
  return (
    <span dir="ltr" className={cn(className, days < 0 && 'text-danger')}>
      {days}
    </span>
  );
}

/** The same number inside a translated sentence: a mark keeps the minus sign before it in Arabic. */
export function dayCountText(days: number): string {
  return days < 0 ? `\u200e${String(days)}` : String(days);
}
