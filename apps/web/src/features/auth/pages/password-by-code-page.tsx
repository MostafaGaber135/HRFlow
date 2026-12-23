// /forgot-password and /accept-invite: address, code from the e-mail, new password, done. Links in our e-mails
// carry the address (reset) or the invite token (invite) after "#"; the route moves it into this tab's history
// entry. An invite shows its address read-only. The design has no screen for these; they reuse the sign-in card.
import { Link, useRouterState } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { CircleCheck, Link2Off, Lock, Mail } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/hr/empty-state';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { InputWithIcon } from '@/components/ui/input';
import { NewPasswordField } from '@/components/ui/new-password-field';
import { isolateLtr, isolateNumbers } from '@/lib/bidi';
import { AuthLayout } from '../components/auth-layout';
import { EmailCodeStep } from '../components/email-code-step';
import { fieldMessage } from '../field-message';
import { lookUpInvite } from '../api/auth-api';
import { usePasswordByCode } from '../hooks/use-password-by-code';
import type { SignInHistoryState } from './sign-in-page';

export type PasswordPath = '/forgot-password' | '/accept-invite';
export interface PasswordHistoryState {
  email?: string;
  inviteToken?: string;
}

type Flow = ReturnType<typeof usePasswordByCode>;

const COPY = {
  '/forgot-password': {
    title: 'forgotTitle',
    subtitle: 'forgotSubtitle',
    codeSubtitle: 'codeSentIfAccount',
    codeBack: 'changeEmail',
    passwordTitle: 'resetTitle',
    passwordSubtitle: 'resetSubtitle',
    doneTitle: 'passwordSaved',
    doneBody: 'passwordSavedDetail',
  },
  '/accept-invite': {
    title: 'inviteTitle',
    subtitle: 'inviteSubtitle',
    codeSubtitle: 'inviteCodeSent',
    codeBack: 'backStep',
    passwordTitle: 'invitePasswordTitle',
    passwordSubtitle: 'invitePasswordSubtitle',
    doneTitle: 'accountReady',
    doneBody: 'accountReadyDetail',
  },
} as const;

function EmailStep({ state, readOnly }: { state: Flow['emailForm']; readOnly: boolean }) {
  const { t } = useTranslation('auth');
  return (
    <form
      className="grid gap-(--auth-form-gap)"
      noValidate
      onSubmit={(event) => {
        void state.submit(event);
      }}
    >
      <Field
        className="gap-(--auth-label-gap)"
        label={t('email')}
        required
        error={fieldMessage(state.form.formState.errors.email, state.messages.email)}
      >
        {(control) => (
          <InputWithIcon
            {...control}
            {...state.form.register('email')}
            icon={Mail}
            type="email"
            dir="ltr"
            autoComplete="username"
            placeholder={t('emailPlaceholder')}
            readOnly={readOnly}
          />
        )}
      </Field>
      <Button type="submit" size="lg" className="h-(--auth-button-h)" disabled={state.pending}>
        {t('sendCode')}
      </Button>
      <Button asChild variant="ghost">
        <Link to="/login">{t('backToSignIn')}</Link>
      </Button>
    </form>
  );
}

function PasswordStep({ state }: { state: Flow['passwordForm'] }) {
  const { t } = useTranslation('auth');
  return (
    <form
      className="grid gap-(--auth-form-gap)"
      noValidate
      onSubmit={(event) => {
        void state.submit(event);
      }}
    >
      <NewPasswordField
        fieldClassName="gap-(--auth-label-gap)"
        label={t('newPassword')}
        error={fieldMessage(state.form.formState.errors.password, state.messages.password)}
        password={state.form.watch('password')}
        icon={Lock}
        {...state.form.register('password')}
      />
      <Button type="submit" size="lg" className="h-(--auth-button-h)" disabled={state.pending}>
        {t('savePassword')}
      </Button>
    </form>
  );
}

function Done({ path, email }: { path: PasswordPath; email: string }) {
  const { t } = useTranslation('auth');
  const prefill: SignInHistoryState = { email };
  return (
    <EmptyState
      tone="success"
      className="px-0 py-4"
      icon={CircleCheck}
      titleAs="h1"
      title={t(COPY[path].doneTitle)}
      description={t(COPY[path].doneBody)}
      action={
        <Button asChild size="lg" className="w-full">
          <Link to="/login" state={prefill as object}>
            {t('signIn')}
          </Link>
        </Button>
      }
    />
  );
}

interface FlowProps {
  path: PasswordPath;
  initialEmail: string;
  inviteToken?: string;
}

function PasswordByCodeFlow({ path, initialEmail, inviteToken }: FlowProps) {
  const { t } = useTranslation('auth');
  const flow = usePasswordByCode(initialEmail, inviteToken);
  const { step } = flow;
  const copy = COPY[path];
  if (step.name === 'done')
    return (
      <AuthLayout>
        <Done path={path} email={flow.email} />
      </AuthLayout>
    );
  if (step.name === 'code')
    return (
      <AuthLayout
        title={t('checkEmailTitle')}
        subtitle={isolateNumbers(t(copy.codeSubtitle, { email: isolateLtr(flow.email) }))}
        keepSubtitle
      >
        <EmailCodeStep
          challenge={step.challenge}
          verify={flow.verify}
          onBack={flow.startOver}
          backLabel={t(copy.codeBack)}
        />
      </AuthLayout>
    );
  if (step.name === 'password')
    return (
      <AuthLayout
        title={t(copy.passwordTitle)}
        subtitle={t(copy.passwordSubtitle)}
        keepSubtitle
        hasRequired
      >
        <PasswordStep state={flow.passwordForm} />
      </AuthLayout>
    );
  return (
    <AuthLayout title={t(copy.title)} subtitle={t(copy.subtitle)} keepSubtitle hasRequired>
      <EmailStep state={flow.emailForm} readOnly={inviteToken !== undefined} />
    </AuthLayout>
  );
}

/** An invite link that was replaced, used or has expired: only an admin can send a new one. */
function InviteUnavailable() {
  const { t } = useTranslation('auth');
  return (
    <AuthLayout>
      <EmptyState
        tone="error"
        className="px-0 py-4"
        icon={Link2Off}
        titleAs="h1"
        title={t('inviteInvalidTitle')}
        description={t('inviteInvalidBody')}
        action={
          <Button asChild size="lg" className="w-full">
            <Link to="/login">{t('backToSignIn')}</Link>
          </Button>
        }
      />
    </AuthLayout>
  );
}

function InviteChecking() {
  const { t } = useTranslation('auth');
  return (
    <AuthLayout>
      <p role="status" className="m-0 text-body-sm text-ink-muted">
        {t('inviteChecking')}
      </p>
    </AuthLayout>
  );
}

function AcceptInvite({ token }: { token: string }) {
  const invite = useQuery({
    queryKey: ['invite', token],
    queryFn: () => lookUpInvite({ token }),
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  });
  if (invite.isPending) return <InviteChecking />;
  if (invite.isError) return <InviteUnavailable />;
  return (
    <PasswordByCodeFlow
      path="/accept-invite"
      initialEmail={invite.data.email}
      inviteToken={token}
    />
  );
}

export function PasswordByCodePage({ path }: { path: PasswordPath }) {
  const state = useRouterState({
    select: ({ location }) => location.state as PasswordHistoryState,
  });
  if (path === '/forgot-password')
    return <PasswordByCodeFlow path={path} initialEmail={state.email ?? ''} />;
  if (!state.inviteToken) return <InviteUnavailable />;
  return <AcceptInvite token={state.inviteToken} />;
}
