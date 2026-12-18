// Tinted message box from the prototype's `note`: an icon and a short sentence (info, warning or danger).
// <Note tone="info" icon={Info}>{t('daysNote')}</Note>.
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { Icon } from './icon';

const TONE_CLASS = {
  info: 'bg-primary-soft text-primary-soft-fg',
  warning: 'bg-warning-soft text-warning-soft-fg',
  danger: 'bg-danger-soft text-danger-soft-fg',
} as const;

interface NoteProps {
  tone: keyof typeof TONE_CLASS;
  icon: LucideIcon;
  className?: string;
  children: ReactNode;
}

export function Note({ tone, icon, className, children }: NoteProps) {
  return (
    <div
      className={cn(
        'flex items-start gap-2 rounded-md px-3 py-2.5 text-body-sm',
        TONE_CLASS[tone],
        className,
      )}
    >
      <Icon icon={icon} size="sm" className="mt-px" />
      <span>{children}</span>
    </div>
  );
}
