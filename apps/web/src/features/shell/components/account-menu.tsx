// Menu behind the avatar: the profile, My month, the other language and Sign out. On phones the language here leaves the page
// title enough room at 360px, and gives employees a way to sign out, which their bottom bar has no slot for.
import { useNavigate } from '@tanstack/react-router';
import { CalendarRange, Languages, LogOut, UserRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLanguage } from '@/features/preferences/use-language';
import { Avatar } from '@/components/ui/avatar';
import { DropdownMenu, type MenuItem } from '@/components/ui/dropdown-menu';
import { useSignOut } from '@/features/auth/hooks/use-auth-actions';
import { MY_MONTH_PATH, PROFILE_PATH } from '../navigation';
import { useSignedInUser } from '../hooks/use-signed-in-user';

function useMenuItems(): MenuItem[] {
  const { t } = useTranslation(['shell', 'common']);
  const { locale, choose } = useLanguage();
  const signOut = useSignOut();
  const navigate = useNavigate();
  return [
    {
      key: 'profile',
      label: t('profile'),
      icon: UserRound,
      onSelect: () => {
        void navigate({ to: PROFILE_PATH });
      },
    },
    {
      key: 'my-month',
      label: t('myMonth'),
      icon: CalendarRange,
      onSelect: () => {
        void navigate({ to: MY_MONTH_PATH });
      },
    },
    {
      key: 'language',
      label: locale === 'ar' ? t('common:languageEnglish') : t('common:languageArabic'),
      icon: Languages,
      onSelect: () => {
        choose(locale === 'ar' ? 'en' : 'ar');
      },
    },
    {
      key: 'sign-out',
      label: t('signOut'),
      icon: LogOut,
      onSelect: () => {
        signOut.mutate();
      },
    },
  ];
}

export function AccountMenu() {
  const { t } = useTranslation('shell');
  const { user, name } = useSignedInUser();
  const items = useMenuItems();
  return (
    <DropdownMenu
      trigger={
        <button
          type="button"
          aria-label={t('accountMenu', { name })}
          className="tap flex-none cursor-pointer rounded-full border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Avatar name={name} seed={user.id} />
        </button>
      }
      items={items}
    />
  );
}
