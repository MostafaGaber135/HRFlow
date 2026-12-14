// Form state and submit for company sign-up, validated by the shared signUpSchema (locale is added on submit).
// On success the user lands on their dashboard and sees the design's "Company account created" toast.
import { zodResolver } from '@hookform/resolvers/zod';
import { signUpSchema } from '@hrflow/shared';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { useLocale } from '@/app/providers/locale-provider';
import { notify } from '@/components/ui/toast';
import { useSignUp } from './use-auth-actions';
import { useServerErrors } from './use-server-errors';

const signUpFormSchema = signUpSchema.omit({ locale: true });
export type SignUpFormInput = z.input<typeof signUpFormSchema>;
type SignUpFormOutput = z.output<typeof signUpFormSchema>;

export function useSignUpForm() {
  const { t } = useTranslation(['validation', 'auth']);
  const { locale } = useLocale();
  const form = useForm<SignUpFormInput, unknown, SignUpFormOutput>({
    resolver: zodResolver(signUpFormSchema),
    defaultValues: {
      companyName: '',
      fullName: '',
      email: '',
      password: '',
      teamSize: '1-10',
      acceptTerms: true,
    },
  });
  const signUp = useSignUp();
  const messages = {
    companyName: t('companyNameRequired'),
    fullName: t('fullNameRequired'),
    email: t('emailInvalid'),
    password: t('passwordTooShort'),
    acceptTerms: t('termsRequired'),
  };
  const showServerError = useServerErrors(form.setError, messages);
  const submit = form.handleSubmit((values) => {
    signUp.mutate(
      { ...values, locale },
      {
        onSuccess: () => notify.success(t('auth:companyCreated'), values.companyName),
        onError: showServerError,
      },
    );
  });
  return { form, submit, pending: signUp.isPending, messages };
}
