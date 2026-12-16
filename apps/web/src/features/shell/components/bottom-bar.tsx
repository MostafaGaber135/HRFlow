// Phone navigation (bundle.css `bottomnav`, under 760px): four slots with the sidebar's items. What does not fit
// opens from "More"; self-service users get Alerts as the fourth. Approvals shows how many are waiting.
import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { Bell, Ellipsis } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DropdownMenu } from '@/components/ui/dropdown-menu';
import { Icon } from '@/components/ui/icon';
import { useUnreadCount } from '@/features/notifications/api/notifications-api';
import { NotificationsPopover } from '@/features/notifications/components/notifications-panel';
import { cn } from '@/lib/cn';
import { useApprovalsCount } from '../hooks/use-approvals-count';
import { useSignedInUser } from '../hooks/use-signed-in-user';
import { bottomBarFor, type NavItem } from '../navigation';
import { UnreadBadge } from './notification-bell';

const ITEM_CLASS =
  'relative grid flex-1 cursor-pointer justify-items-center gap-0.5 rounded-md border-0 bg-transparent px-0.5 py-1.5 text-micro font-semibold text-ink-muted no-underline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring';
const ACTIVE_CLASS = 'bg-primary-soft text-primary-soft-fg';
const BADGE_POSITION = 'top-0.5 end-[calc(50%-18px)]';

function BarLink({ item, pathname }: { item: NavItem; pathname: string }) {
  const { t } = useTranslation('shell');
  const approvals = useApprovalsCount();
  const active = pathname.startsWith(item.path);
  return (
    <Link
      to={item.path}
      aria-current={active ? 'page' : undefined}
      className={cn(ITEM_CLASS, active && ACTIVE_CLASS)}
    >
      <Icon icon={item.icon} />
      <span>{t(item.labelKey)}</span>
      {item.path === '/approvals' ? (
        <UnreadBadge count={approvals} className={BADGE_POSITION} />
      ) : null}
    </Link>
  );
}

function MoreMenu({ items, pathname }: { items: readonly NavItem[]; pathname: string }) {
  const { t } = useTranslation('shell');
  const navigate = useNavigate();
  const active = items.some((item) => pathname.startsWith(item.path));
  return (
    <DropdownMenu
      trigger={
        <button type="button" className={cn(ITEM_CLASS, active && ACTIVE_CLASS)}>
          <Icon icon={Ellipsis} />
          <span>{t('more')}</span>
        </button>
      }
      items={items.map((item) => ({
        key: item.path,
        label: t(item.labelKey),
        icon: item.icon,
        onSelect: () => void navigate({ to: item.path }),
      }))}
    />
  );
}

function AlertsButton() {
  const { t } = useTranslation(['shell', 'common']);
  const unread = useUnreadCount();
  return (
    <NotificationsPopover
      trigger={
        <button type="button" className={ITEM_CLASS}>
          <Icon icon={Bell} />
          <span>{t('alerts')}</span>
          {unread > 0 ? <span className="sr-only">: {unread}</span> : null}
          <UnreadBadge count={unread} className={BADGE_POSITION} />
        </button>
      }
    />
  );
}

export function BottomBar() {
  const { t } = useTranslation('shell');
  const { user } = useSignedInUser();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { items, more, alertsSlot } = bottomBarFor(user.permissions);
  return (
    <nav
      aria-label={t('bottomNavigation')}
      className="hidden flex-none justify-around border-t border-border bg-surface px-1 pt-1.5 pb-[calc(6px+env(safe-area-inset-bottom,0px))] max-phone:flex"
    >
      {items.map((item) => (
        <BarLink key={item.path} item={item} pathname={pathname} />
      ))}
      {more.length > 0 ? <MoreMenu items={more} pathname={pathname} /> : null}
      {alertsSlot ? <AlertsButton /> : null}
    </nav>
  );
}
