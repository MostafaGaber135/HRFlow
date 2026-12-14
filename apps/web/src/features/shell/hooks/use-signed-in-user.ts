// The signed-in user inside the app shell, with names in the current language. The authenticated route
// guarantees a session before the shell renders, so a missing one is a programming error.
import type { SessionUser } from '@hrflow/shared';
import { useLocale } from '@/app/providers/locale-provider';
import { useSessionStore } from '@/features/auth/session-store';

export interface SignedInUser {
  user: SessionUser;
  name: string;
  roleName: string;
  companyName: string;
}

export function useSignedInUser(): SignedInUser {
  const { locale } = useLocale();
  const user = useSessionStore((state) => state.session?.user);
  if (!user) throw new Error('useSignedInUser needs an authenticated session');
  return {
    user,
    name: user.name[locale],
    roleName: user.role.name[locale],
    companyName: user.company.name[locale],
  };
}
