// /reset-password and /accept-invite: opened from an e-mail, they ask for a new password. The route moves the
// link's secret into this tab's history entry, so it is not left in the address bar.
import { Link, useRouterState } from '@tanstack/react-router';
import { Link2Off, Lock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/hr/empty-state';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { PasswordInput } from '@/components/ui/password-input';
import { AuthLayout } from '../components/auth-layout';
import { fieldMessage } from '../field-message';
import { useSetPasswordForm } from '../hooks/use-password-links';

export type LinkPath = '/reset-password' | '/accept-invite';
export interface LinkHistoryState {
  linkToken?: string;
}

const COPY = {
  '/reset-password': {
    title: 'resetTitle',
    subtitle: 'resetSubtitle',
    invalid: 'resetLinkInvalidBody',
  },
  '/accept-invite': {
    title: 'inviteTitle',
    subtitle: 'inviteSubtitle',
    invalid: 'inviteLinkInvalidBody',
  },
} as const;

type SetPasswordState = ReturnType<typeof useSetPasswordForm>;

function NewPasswordField({ state }: { state: SetPasswordState }) {
  const { t } = useTranslation('auth');
  return (
    <Field
      className="gap-(--auth-label-gap)"
      label={t('newPassword')}
      help={t('passwordHelp')}
      error={fieldMessage(state.form.formState.errors.password, state.messages.password)}
    >
      {(control) => (
        <PasswordInput
          {...control}
          {...state.form.register('password')}
          icon={Lock}
          autoComplete="new-password"
        />
      )}
    </Field>
  );
}

function SetPasswordForm({ state }: { state: SetPasswordState }) {
  const { t } = useTranslation('auth');
  return (
    <form
      className="grid gap-(--auth-form-gap)"
      noValidate
      onSubmit={(event) => {
        void state.submit(event);
      }}
    >
      <NewPasswordField state={state} />
      <Button type="submit" size="lg" className="h-(--auth-button-h)" disabled={state.pending}>
        {t('savePassword')}
      </Button>
    </form>
  );
}

function LinkInvalid({ path }: { path: LinkPath }) {
  const { t } = useTranslation('auth');
  return (
    <EmptyState
      tone="error"
      icon={Link2Off}
      title={t('linkInvalidTitle')}
      description={t(COPY[path].invalid)}
      action={
        <Button asChild>
          <Link to="/forgot-password">{t('askForLink')}</Link>
        </Button>
      }
    />
  );
}

export function SetPasswordPage({ path }: { path: LinkPath }) {
  const { t } = useTranslation('auth');
  const token = useRouterState({
    select: (state) => (state.location.state as LinkHistoryState).linkToken ?? '',
  });
  const state = useSetPasswordForm(token);
  return (
    <AuthLayout title={t(COPY[path].title)} subtitle={t(COPY[path].subtitle)} keepSubtitle>
      {!token || state.linkInvalid ? (
        <LinkInvalid path={path} />
      ) : (
        <SetPasswordForm state={state} />
      )}
    </AuthLayout>
  );
}
