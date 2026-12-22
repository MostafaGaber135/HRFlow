// /not-me: the "This wasn't me" button of the new-sign-in e-mail. Nothing happens on opening the link (mail programs
// open links to scan them); the person presses the button. The token arrives after "#" and lives in this tab's history.
import { Link, useRouterState } from '@tanstack/react-router';
import { useMutation } from '@tanstack/react-query';
import { CircleCheck, Link2Off, ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/hr/empty-state';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { useErrorText } from '@/lib/use-error-text';
import { ApiRequestError } from '@/lib/api-client';
import { disownSignIn } from '../api/auth-api';
import { AuthLayout } from '../components/auth-layout';

export interface NotMeHistoryState {
  notMeToken?: string;
}

function Outcome({ done }: { done: boolean }) {
  const { t } = useTranslation('auth');
  return (
    <AuthLayout>
      <EmptyState
        tone={done ? 'success' : 'error'}
        className="px-0 py-4"
        icon={done ? CircleCheck : Link2Off}
        titleAs="h1"
        title={t(done ? 'notMeDoneTitle' : 'notMeInvalidTitle')}
        description={t(done ? 'notMeDoneBody' : 'notMeInvalidBody')}
        action={
          <Button asChild size="lg" className="w-full">
            <Link to="/forgot-password">{t('chooseNewPassword')}</Link>
          </Button>
        }
      />
    </AuthLayout>
  );
}

export function NotMePage() {
  const { t } = useTranslation(['auth', 'errors']);
  const errorText = useErrorText();
  const token = useRouterState({
    select: ({ location }) => (location.state as NotMeHistoryState).notMeToken,
  });
  const disown = useMutation({ mutationFn: (value: string) => disownSignIn({ token: value }) });
  const gone = disown.error instanceof ApiRequestError && disown.error.code === 'LINK_INVALID';
  if (!token || gone) return <Outcome done={false} />;
  if (disown.isSuccess) return <Outcome done />;
  return (
    <AuthLayout title={t('notMeTitle')} subtitle={t('notMeBody')} keepSubtitle>
      <div className="grid gap-(--auth-form-gap)">
        <Button
          size="lg"
          variant="destructive"
          className="h-(--auth-button-h)"
          disabled={disown.isPending}
          onClick={() => {
            disown.mutate(token, {
              onError: (error) => {
                if (!(error instanceof ApiRequestError && error.code === 'LINK_INVALID'))
                  notify.danger(errorText(error));
              },
            });
          }}
        >
          <ShieldAlert aria-hidden="true" className="size-4" />
          {t('notMeButton')}
        </Button>
        <Button asChild variant="ghost">
          <Link to="/login">{t('backToSignIn')}</Link>
        </Button>
      </div>
    </AuthLayout>
  );
}
