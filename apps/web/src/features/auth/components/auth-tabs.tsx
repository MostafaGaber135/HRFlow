// "Sign in | Create company" switch at the top of the auth card. Each tab is a link, so /login and /signup
// stay real URLs; styled as the prototype's full-width segmented control.
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';

const TAB_CLASS =
  'flex h-(--auth-tab-h) flex-1 items-center justify-center rounded-segment text-center text-body-sm font-semibold text-ink-muted no-underline hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring';
const ACTIVE_CLASS = 'bg-surface text-ink shadow-sm';

export function AuthTabs({ active }: { active: 'sign-in' | 'sign-up' }) {
  const { t } = useTranslation('auth');
  return (
    <nav className="mb-(--auth-tabs-gap) flex gap-0.5 rounded-md bg-muted p-0.75">
      <Link
        to="/login"
        className={cn(TAB_CLASS, active === 'sign-in' && ACTIVE_CLASS)}
        aria-current={active === 'sign-in' ? 'page' : undefined}
      >
        {t('signInTab')}
      </Link>
      <Link
        to="/signup"
        className={cn(TAB_CLASS, active === 'sign-up' && ACTIVE_CLASS)}
        aria-current={active === 'sign-up' ? 'page' : undefined}
      >
        {t('signUpTab')}
      </Link>
    </nav>
  );
}
