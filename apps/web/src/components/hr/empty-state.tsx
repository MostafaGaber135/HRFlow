// Empty and error states for every list (bundle.css `empty`): icon, title, one sentence, one next action.
// <EmptyState icon={Inbox} title=… description=… action={<Button …/>} />; tone sets the icon fill.
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Icon } from '@/components/ui/icon';
import { cn } from '@/lib/cn';

const TONES = {
  default: 'bg-muted text-ink-muted',
  error: 'bg-danger-soft text-danger-soft-fg',
  success: 'bg-success-soft text-success-soft-fg',
} as const;

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  tone?: 'default' | 'error' | 'success';
  /** 'h1' when the state is the whole page. */
  titleAs?: 'p' | 'h1';
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  tone = 'default',
  titleAs: Title = 'p',
  className,
}: EmptyStateProps) {
  const isError = tone === 'error';
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={cn(
        'grid justify-items-center gap-2 px-6 py-12 text-center text-ink-muted',
        className,
      )}
    >
      <div className={cn('mb-1 grid size-14 place-items-center rounded-full', TONES[tone])}>
        <Icon icon={icon} size="empty" />
      </div>
      <Title className="m-0 text-title-sm text-ink">{title}</Title>
      <p className="m-0 mb-2 max-w-90 text-body-sm">{description}</p>
      {action}
    </div>
  );
}
