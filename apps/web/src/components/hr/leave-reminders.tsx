// Reminders about taking annual leave (Law 14 of 2025, Art. 125, pending legal review): fewer days taken than the
// yearly minimum, no block of six days in a row, or days old enough to need settling. They never block a request.
// Home passes `onDismiss`, which adds the close button; the leave form always shows them.
import type { LeaveWarning } from '@hrflow/shared';
import { TriangleAlert, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { cn } from '@/lib/cn';

interface LeaveRemindersProps {
  warnings: readonly LeaveWarning[];
  toSettle: number;
  onDismiss?: () => void;
  className?: string;
}

export function LeaveReminders({ warnings, toSettle, onDismiss, className }: LeaveRemindersProps) {
  const { t } = useTranslation('leave');
  if (warnings.length === 0) return null;
  return (
    <div
      role="status"
      className={cn(
        'flex items-start gap-2.5 rounded-lg border border-border bg-surface py-2.5 ps-4 pe-2.5 text-body-sm',
        className,
      )}
    >
      <Icon icon={TriangleAlert} size="sm" className="mt-0.5 text-warning" />
      <div className="min-w-0 grow">
        <ul className="m-0 grid list-none gap-0.5 p-0">
          {warnings.map((warning) => (
            <li key={warning}>
              {warning === 'BALANCE_TO_SETTLE'
                ? t('settleReminder', { count: toSettle })
                : t(`reminders.${warning}`)}
            </li>
          ))}
        </ul>
        <p className="m-0 mt-1 text-caption text-ink-muted">{t('reminders.title')}</p>
      </div>
      {onDismiss ? (
        <IconButton size="sm" label={t('reminders.dismiss')} onClick={onDismiss}>
          <Icon icon={X} size="sm" />
        </IconButton>
      ) : null}
    </div>
  );
}
