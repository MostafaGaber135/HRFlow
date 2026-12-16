// Phone-only menu behind the avatar: the other language and Sign out. Keeping the language here leaves the page
// title enough room at 360px, and gives employees a way to sign out, which their bottom bar has no slot for.
import { Languages, LogOut } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLanguage } from '@/features/preferences/use-language';
import { Avatar } from '@/components/ui/avatar';
import { DropdownMenu } from '@/components/ui/dropdown-menu';
import { useSignOut } from '@/features/auth/hooks/use-auth-actions';
import { useSignedInUser } from '../hooks/use-signed-in-user';

export function AccountMenu() {
  const { t } = useTranslation(['shell', 'common']);
  const { locale, choose } = useLanguage();
  const { user, name } = useSignedInUser();
  const signOut = useSignOut();
  return (
    <DropdownMenu
      trigger={
        <button
          type="button"
          aria-label={t('accountMenu', { name })}
          className="flex-none cursor-pointer rounded-full border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring phone:hidden"
        >
          <Avatar name={name} seed={user.id} />
        </button>
      }
      items={[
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
      ]}
    />
  );
}
