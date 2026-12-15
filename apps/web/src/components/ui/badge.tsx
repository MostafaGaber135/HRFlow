// Status badge from bundle.css `badge`: soft fill + matching ink, always with a word; dot or icon, never color alone.
// <Badge tone="success" icon={Check}>Present</Badge>; without an icon a leading dot is drawn.
import { cva, type VariantProps } from 'class-variance-authority';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from './icon';

export const badgeVariants = cva(
  'inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-caption font-semibold leading-none',
  {
    variants: {
      tone: {
        success: 'bg-success-soft text-success-soft-fg',
        warning: 'bg-warning-soft text-warning-soft-fg',
        danger: 'bg-danger-soft text-danger-soft-fg',
        info: 'bg-primary-soft text-primary-soft-fg',
        neutral: 'bg-muted text-ink-muted',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

export type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>['tone']>;

interface BadgeProps {
  tone?: BadgeTone;
  icon?: LucideIcon;
  /** No leading dot: for counts and date ranges, which are not statuses. */
  plain?: boolean;
  className?: string;
  children: ReactNode;
}

export function Badge({ tone, icon, plain = false, className, children }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ tone }), className)}>
      {icon ? (
        <Icon icon={icon} size="badge" />
      ) : plain ? null : (
        <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      )}
      {children}
    </span>
  );
}
