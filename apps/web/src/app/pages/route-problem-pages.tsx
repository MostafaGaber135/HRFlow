// What the router shows when a page crashes or an address does not exist: one sentence and a way out.
// Error details go to the console only, never to the screen.
import { SearchX, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/hr/empty-state';
import { Button } from '@/components/ui/button';

export function RouteErrorPage() {
  const { t } = useTranslation('common');
  return (
    <main className="grid min-h-[60dvh] place-content-center">
      <EmptyState
        tone="error"
        icon={TriangleAlert}
        titleAs="h1"
        title={t('crashTitle')}
        description={t('crashBody')}
        action={
          <Button
            onClick={() => {
              window.location.reload();
            }}
          >
            {t('reload')}
          </Button>
        }
      />
    </main>
  );
}

export function NotFoundPage() {
  const { t } = useTranslation('common');
  return (
    <main className="grid min-h-[60dvh] place-content-center">
      <EmptyState
        icon={SearchX}
        titleAs="h1"
        title={t('notFoundTitle')}
        description={t('notFoundBody')}
        action={
          <Button asChild>
            <a href="/">{t('goToStart')}</a>
          </Button>
        }
      />
    </main>
  );
}
