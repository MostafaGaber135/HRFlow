// /login: "Welcome back" card with the sign-in form, and on the public demo its one-click sign-in.
// A ?redirect= path (checked by safeRedirectPath) is honoured after sign-in.
import { useRouterState } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useAccountMail } from '@/features/demo/api/demo-api';
import { DemoSignIn } from '@/features/demo/components/demo-sign-in';
import { AuthLayout } from '../components/auth-layout';
import { AuthTabs } from '../components/auth-tabs';
import { SignInForm } from '../components/sign-in-form';
import { VerifyEmailCard } from '../components/verify-email-card';
import { useSignInForm } from '../hooks/use-sign-in-form';

/** History state that pre-fills the email after a password reset without putting it in the URL. */
export interface SignInHistoryState {
  email?: string;
}

export function SignInPage({ redirect }: { redirect?: string }) {
  const { t } = useTranslation('auth');
  const knownEmail = useRouterState({
    select: (state) => (state.location.state as SignInHistoryState).email,
  });
  const accountMail = useAccountMail();
  const state = useSignInForm(redirect, knownEmail);
  if (state.verification)
    return (
      <VerifyEmailCard
        email={state.form.getValues('email')}
        challenge={state.verification}
        verify={state.confirm}
        onBack={state.startOver}
        backLabel={t('backToSignIn')}
      />
    );
  return (
    <AuthLayout title={t('welcomeBack')} subtitle={t('signInSubtitle')} hasRequired>
      {accountMail ? <AuthTabs active="sign-in" /> : null}
      <SignInForm state={state} canReset={accountMail} />
      <DemoSignIn />
    </AuthLayout>
  );
}
