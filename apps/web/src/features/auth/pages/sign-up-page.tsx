// /signup: "Get started with HRFlow" card with the company sign-up form. The demo row switches to sign-in
// with the sample email pre-filled (passed in history state, not in the URL).
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { AuthLayout } from '../components/auth-layout';
import { AuthTabs } from '../components/auth-tabs';
import { DemoSignIn } from '../components/demo-sign-in';
import { SignUpForm } from '../components/sign-up-form';
import { VerifyEmailCard } from '../components/verify-email-card';
import { useSignUpForm } from '../hooks/use-sign-up-form';

export function SignUpPage() {
  const { t } = useTranslation('auth');
  const navigate = useNavigate();
  const state = useSignUpForm();
  const pickDemo = (email: string) => {
    void navigate({ to: '/login', state: (previous) => ({ ...previous, demoEmail: email }) });
  };
  if (state.verification)
    return (
      <VerifyEmailCard
        email={state.form.getValues('email')}
        challenge={state.verification}
        verify={state.confirm}
        onBack={state.startOver}
        backLabel={t('changeEmail')}
      />
    );
  return (
    <AuthLayout
      title={t('getStarted')}
      subtitle={t('signUpSubtitle')}
      footer={<DemoSignIn onPick={pickDemo} />}
    >
      <AuthTabs active="sign-up" />
      <SignUpForm state={state} />
    </AuthLayout>
  );
}
