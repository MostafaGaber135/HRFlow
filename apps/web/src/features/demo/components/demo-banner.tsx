// Above every page of the public demo: the data is not real, and the way out. It also asks for the page's data again
// when the language changes, because the server answers the sample reasons and comments in the language on screen.
import { useQueryClient } from '@tanstack/react-query';
import { FlaskConical, LogOut } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { useSignOut } from '@/features/auth/hooks/use-auth-actions';
import { useIsDemo } from '../use-is-demo';

function useContentInLanguage() {
  const queryClient = useQueryClient();
  const { locale } = useLocale();
  const answered = useRef(locale);
  useEffect(() => {
    if (answered.current === locale) return;
    answered.current = locale;
    // An answer still on its way was asked for in the other language, and a first load would not be asked for again.
    void queryClient.cancelQueries().then(() => queryClient.invalidateQueries());
  }, [locale, queryClient]);
}

function Banner() {
  const { t } = useTranslation('demo');
  const signOut = useSignOut();
  useContentInLanguage();
  return (
    <aside
      aria-label={t('label')}
      className="flex flex-none items-center justify-center gap-3 border-b border-border bg-warning-soft px-3.5 py-1.5 text-body-sm font-medium text-warning-soft-fg"
    >
      <Icon icon={FlaskConical} size="sm" className="flex-none" />
      <span>{t('banner')}</span>
      <Button
        size="sm"
        variant="outline"
        disabled={signOut.isPending}
        onClick={() => {
          signOut.mutate();
        }}
      >
        <Icon icon={LogOut} directional />
        {t('exit')}
      </Button>
    </aside>
  );
}

export function DemoBanner() {
  return useIsDemo() ? <Banner /> : null;
}
