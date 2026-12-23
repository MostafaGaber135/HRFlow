// /signup: "Get started with HRFlow" card with the company sign-up form, then the e-mailed code.
// The design's quick demo row is left out on purpose: the login pages offer no shortcuts.
import { useTranslation } from 'react-i18next';
import { AuthLayout } from '../components/auth-layout';
import { AuthTabs } from '../components/auth-tabs';
import { SignUpForm } from '../components/sign-up-form';
import { VerifyEmailCard } from '../components/verify-email-card';
import { useSignUpForm } from '../hooks/use-sign-up-form';

export function SignUpPage() {
  const { t } = useTranslation('auth');
  const state = useSignUpForm();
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
    <AuthLayout title={t('getStarted')} subtitle={t('signUpSubtitle')} hasRequired>
      <AuthTabs active="sign-up" />
      <SignUpForm state={state} />
    </AuthLayout>
  );
}
