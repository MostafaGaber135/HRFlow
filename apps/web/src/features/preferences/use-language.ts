// The language on screen and the one saved in the person's profile, kept the same: the saved one wins when they
// sign in, and choosing another one anywhere saves it at once, so the e-mails follow. Demo accounts are shared: there the
// choice stays on the visitor's device.
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { notify } from '@/components/ui/toast';
import { useSessionStore } from '@/features/auth/session-store';
import { isDemoSession, useIsDemo } from '@/features/demo/use-is-demo';
import type { AppLocale } from '@/i18n';
import { apiRequest } from '@/lib/api-client';

function saveLocale(locale: AppLocale): Promise<undefined> {
  return apiRequest('/me/preferences', { method: 'PATCH', body: { locale } });
}

export function useLanguage() {
  const { t } = useTranslation('errors');
  const { locale, setLocale } = useLocale();
  const choose = (next: AppLocale) => {
    setLocale(next);
    const { session, updateUser } = useSessionStore.getState();
    if (!session || isDemoSession()) return;
    updateUser({ locale: next });
    saveLocale(next).catch(() => notify.danger(t('GENERIC')));
  };
  return { locale, choose };
}

/** Rendered once at the root. */
export function LanguageSync() {
  const { locale, setLocale } = useLocale();
  const isDemo = useIsDemo();
  const userId = useSessionStore((state) => state.session?.user.id);
  const saved = useSessionStore((state) => state.session?.user.locale);
  useEffect(() => {
    if (!userId || isDemo) return;
    if (saved) {
      if (saved !== locale) setLocale(saved);
      return;
    }
    // An account from before languages were saved: keep the one on screen. Once, even if this effect runs twice.
    if (useSessionStore.getState().session?.user.locale) return;
    useSessionStore.getState().updateUser({ locale });
    saveLocale(locale).catch(() => undefined);
    // Only a new person or a newly saved language matters here, not a change on screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, saved]);
  return null;
}
