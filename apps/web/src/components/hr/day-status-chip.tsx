// Legend chip for the attendance calendar (design "calendar day key"): soft fill + icon + word per day status.
// Holidays use a dashed outline with no fill, matching weekend cells.
import { Check, Clock, Flag, Send, X, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { cn } from '@/lib/cn';

export type DayStatus = 'present' | 'late' | 'absent' | 'leave' | 'holiday';

const STATUS_STYLE: Record<DayStatus, { icon: LucideIcon; className: string }> = {
  present: { icon: Check, className: 'bg-success-soft text-success-soft-fg' },
  late: { icon: Clock, className: 'bg-warning-soft text-warning-soft-fg' },
  absent: { icon: X, className: 'bg-danger-soft text-danger-soft-fg' },
  leave: { icon: Send, className: 'bg-primary-soft text-primary-soft-fg' },
  holiday: { icon: Flag, className: 'border border-dashed border-border-strong text-ink-muted' },
};

export function DayStatusChip({ status, label }: { status: DayStatus; label: ReactNode }) {
  const style = STATUS_STYLE[status];
  return (
    <span
      className={cn(
        'inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-caption font-semibold',
        style.className,
      )}
    >
      <Icon icon={style.icon} size="badge" />
      {label}
    </span>
  );
}
