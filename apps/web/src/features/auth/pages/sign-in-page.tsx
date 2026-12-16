// /login: "Welcome back" card with the sign-in form and the design's quick demo row.
// A ?redirect= path (checked by safeRedirectPath) is honoured after sign-in.
import { useRouterState } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { AuthLayout } from '../components/auth-layout';
import { AuthTabs } from '../components/auth-tabs';
import { DemoSignIn } from '../components/demo-sign-in';
import { SignInForm } from '../components/sign-in-form';
import { VerifyEmailCard } from '../components/verify-email-card';
import { useSignInForm } from '../hooks/use-sign-in-form';

/** History state used by the sign-up page's demo row to pre-fill an email without putting it in the URL. */
export interface SignInHistoryState {
  demoEmail?: string;
}

export function SignInPage({ redirect }: { redirect?: string }) {
  const { t } = useTranslation('auth');
  const demoEmail = useRouterState({
    select: (state) => (state.location.state as SignInHistoryState).demoEmail,
  });
  const state = useSignInForm(redirect, demoEmail);
  const pickDemo = (email: string) => {
    state.form.setValue('email', email, { shouldValidate: false });
    state.form.setFocus('password');
  };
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
    <AuthLayout
      title={t('welcomeBack')}
      subtitle={t('signInSubtitle')}
      footer={<DemoSignIn onPick={pickDemo} />}
    >
      <AuthTabs active="sign-in" />
      <SignInForm state={state} />
    </AuthLayout>
  );
}
