// Top bar from the prototype: sidebar toggle, page title, language, theme, notifications and the avatar.
// The prototype's "View as" role switcher and phone-preview button are design-tool controls and are left out.
import { Menu } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/avatar';
import { BrandMark } from '@/components/ui/brand-mark';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { LanguageSwitch } from '@/features/preferences/components/language-switch';
import { ThemeToggle } from '@/features/preferences/components/theme-toggle';
import { useSignedInUser } from '../hooks/use-signed-in-user';
import { AccountMenu } from './account-menu';
import { NotificationBell } from './notification-bell';

interface TopBarProps {
  title: string;
  onToggleSidebar: () => void;
}

export function TopBar({ title, onToggleSidebar }: TopBarProps) {
  const { t } = useTranslation('shell');
  const { user, name } = useSignedInUser();
  return (
    <header className="flex h-16 flex-none items-center gap-2.5 border-b border-border bg-surface px-6 max-phone:h-14 max-phone:gap-1 max-phone:px-3.5">
      <IconButton label={t('toggleSidebar')} onClick={onToggleSidebar} className="max-phone:hidden">
        <Icon icon={Menu} />
      </IconButton>
      <BrandMark className="max-[374px]:hidden phone:hidden" />
      <div data-slot="page-title" className="truncate text-title-md max-phone:ms-1">
        {title}
      </div>
      <div className="min-w-0 flex-1" />
      <LanguageSwitch className="max-phone:hidden" />
      <ThemeToggle />
      <NotificationBell />
      <Avatar name={name} seed={user.id} className="max-phone:hidden" />
      <AccountMenu />
    </header>
  );
}
