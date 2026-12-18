// Reminders about taking annual leave (Law 14 of 2025, Art. 125, pending legal review): fewer days taken than the
// yearly minimum, no block of six days in a row, or days old enough to need settling. They never block a request.
import type { LeaveWarning } from '@hrflow/shared';
import { TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Note } from '@/components/ui/note';

interface LeaveRemindersProps {
  warnings: readonly LeaveWarning[];
  toSettle: number;
  className?: string;
}

export function LeaveReminders({ warnings, toSettle, className }: LeaveRemindersProps) {
  const { t } = useTranslation('leave');
  if (warnings.length === 0) return null;
  return (
    <div role="status" className={className}>
      <Note tone="warning" icon={TriangleAlert}>
        <b>{t('reminders.title')}</b>
        <ul className="m-0 mt-1 list-disc ps-4">
          {warnings.map((warning) => (
            <li key={warning}>
              {warning === 'BALANCE_TO_SETTLE'
                ? t('settleReminder', { count: toSettle })
                : t(`reminders.${warning}`)}
            </li>
          ))}
        </ul>
      </Note>
    </div>
  );
}
