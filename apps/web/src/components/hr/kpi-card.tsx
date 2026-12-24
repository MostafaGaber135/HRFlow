// Headline figures from the prototype's `kpi`: a soft icon tile, a label, one big number and an optional caption.
// <KpiGrid><KpiCard tone="success" icon={Check} label="Present" value="4" caption="of 7 employees" /></KpiGrid>.
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';

const KPI_COUNT = 4;

const TONE_CLASS = {
  success: 'bg-success-soft text-success-soft-fg',
  warning: 'bg-warning-soft text-warning-soft-fg',
  danger: 'bg-danger-soft text-danger-soft-fg',
  info: 'bg-primary-soft text-primary-soft-fg',
} as const;

interface KpiCardProps {
  tone: keyof typeof TONE_CLASS;
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  caption?: string;
  className?: string;
}

export function KpiCard({ tone, icon, label, value, caption, className }: KpiCardProps) {
  return (
    <Card
      className={cn(
        'flex items-center gap-4 px-5 py-4.5 max-phone:gap-2.5 max-phone:p-3',
        className,
      )}
    >
      <span
        className={cn(
          'grid size-11 flex-none place-items-center rounded-[12px] max-phone:size-9',
          TONE_CLASS[tone],
        )}
      >
        <Icon icon={icon} />
      </span>
      <div className="min-w-0">
        <div className="text-body-sm font-semibold text-ink-muted">{label}</div>
        <div className="text-display-md leading-[2.25rem] tabular-nums">{value}</div>
        {caption ? <div className="text-caption font-normal text-ink-muted">{caption}</div> : null}
      </div>
    </Card>
  );
}

const GRID_CLASS = 'grid auto-rows-fr gap-5 max-phone:gap-2.5';

export function KpiGrid({ children }: { children: ReactNode }) {
  return <div className={cn(GRID_CLASS, 'grid-cols-4 max-wide:grid-cols-2')}>{children}</div>;
}

/** For amounts of money: four in a row only where the page, beside the sidebar, has room for long ones. */
export function KpiMoneyGrid({ children }: { children: ReactNode }) {
  return (
    <div className="@container">
      <div className={cn(GRID_CLASS, 'grid-cols-2 @min-[72.5rem]:grid-cols-4')}>{children}</div>
    </div>
  );
}

export function KpiGridSkeleton() {
  return (
    <KpiGrid>
      {Array.from({ length: KPI_COUNT }, (_, index) => (
        <Skeleton key={index} className="h-23.5 w-full rounded-lg" />
      ))}
    </KpiGrid>
  );
}
