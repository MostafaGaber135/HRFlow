// Bell with the unread count badge (bundle.css `dot`). The badge reads from the server; the panel it opens
// is built with notifications in phase 7, so for now the button only announces the count.
import { Bell } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { useUnreadCount } from '../hooks/use-unread-count';

const BADGE_CLASS =
  'pointer-events-none absolute top-1 end-0.75 h-4 min-w-4 rounded-full bg-danger px-1 text-center text-rail-count leading-4 font-bold text-danger-fg not-italic';

export function UnreadBadge({ count, className }: { count: number; className?: string }) {
  if (count === 0) return null;
  return (
    <i aria-hidden="true" className={className ? `${BADGE_CLASS} ${className}` : BADGE_CLASS}>
      {count}
    </i>
  );
}

export function NotificationBell() {
  const { t } = useTranslation();
  const unread = useUnreadCount();
  const label = unread > 0 ? `${t('notifications')} (${String(unread)})` : t('notifications');
  return (
    <IconButton label={label} className="relative">
      <Icon icon={Bell} />
      <UnreadBadge count={unread} />
    </IconButton>
  );
}
