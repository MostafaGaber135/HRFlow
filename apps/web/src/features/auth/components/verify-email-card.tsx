// The code step as a whole sign-in/sign-up page: after the sign-up form, or when an unconfirmed person signs in.
import { useTranslation } from 'react-i18next';
import { isolateLtr, isolateNumbers } from '@/lib/bidi';
import type { EmailCodeOptions } from '../hooks/use-email-code';
import { AuthLayout } from './auth-layout';
import { EmailCodeStep } from './email-code-step';

interface VerifyEmailCardProps extends EmailCodeOptions {
  email: string;
  onBack: () => void;
  backLabel: string;
}

export function VerifyEmailCard({ email, ...step }: VerifyEmailCardProps) {
  const { t } = useTranslation('auth');
  return (
    <AuthLayout
      title={t('checkEmailTitle')}
      subtitle={isolateNumbers(t('codeSent', { email: isolateLtr(email) }))}
      keepSubtitle
    >
      <EmailCodeStep {...step} />
    </AuthLayout>
  );
}
