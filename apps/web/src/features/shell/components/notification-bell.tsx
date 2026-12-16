// Bell with the unread count badge (bundle.css `dot`); it opens the notifications panel.
import { Bell } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { IconWithCount } from '@/components/ui/count-badge';
import { IconButton } from '@/components/ui/icon-button';
import { useUnreadCount } from '@/features/notifications/api/notifications-api';
import { NotificationsPopover } from '@/features/notifications/components/notifications-panel';

export function NotificationBell() {
  const { t } = useTranslation();
  const unread = useUnreadCount();
  const label = unread > 0 ? `${t('notifications')}: ${String(unread)}` : t('notifications');
  return (
    <NotificationsPopover
      trigger={
        <IconButton label={label}>
          <IconWithCount icon={Bell} count={unread} tone="danger" />
        </IconButton>
      }
    />
  );
}
