// What the router shows when a page crashes, is not for this person, does not exist, or the server does not answer: one
// sentence and a way out.
// Error details go to the console only, never to the screen.
import type { ErrorComponentProps } from '@tanstack/react-router';
import { Lock, SearchX, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/hr/empty-state';
import { NoAnswerScreen } from '@/components/hr/splash-screen';
import { Button } from '@/components/ui/button';
import { NoAccessError } from '../no-access';
import { NoAnswerError } from '../no-answer';

/** Drawn inside the app, which already has the <main>. */
function NoAccess() {
  const { t } = useTranslation('common');
  return (
    <div className="grid min-h-[60dvh] place-content-center">
      <EmptyState
        icon={Lock}
        titleAs="h1"
        title={t('noAccessTitle')}
        description={t('noAccessBody')}
        action={
          <Button asChild>
            <a href="/">{t('goToStart')}</a>
          </Button>
        }
      />
    </div>
  );
}

export function RouteErrorPage({ error }: ErrorComponentProps) {
  if (error instanceof NoAnswerError) return <NoAnswerScreen />;
  return error instanceof NoAccessError ? <NoAccess /> : <Crash />;
}

function Crash() {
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
