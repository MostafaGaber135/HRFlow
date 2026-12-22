// Form state and submit for company sign-up, validated by the shared signUpSchema (locale is added on submit).
// The account exists once the code from the e-mail is confirmed; then the person lands on their dashboard with the design's "Company account created" toast.
import { zodResolver } from '@hookform/resolvers/zod';
import { signUpSchema, type OtpCheckInput } from '@hrflow/shared';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { useLocale } from '@/app/providers/locale-provider';
import { notify } from '@/components/ui/toast';
import { signUp } from '../api/auth-api';
import { useConfirmEmail } from './use-auth-actions';
import { useServerErrors } from './use-server-errors';

/** The box starts empty, so the form holds a boolean; only a ticked one passes. */
const signUpFormSchema = signUpSchema
  .omit({ locale: true })
  .extend({ acceptTerms: z.boolean().pipe(signUpSchema.shape.acceptTerms) });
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
      acceptTerms: false,
    },
  });
  const request = useMutation({ mutationFn: signUp });
  const confirmEmail = useConfirmEmail();
  const messages = {
    companyName: t('companyNameRequired'),
    fullName: t('fullNameRequired'),
    email: t('emailInvalid'),
    password: t('passwordWeak'),
    acceptTerms: t('termsRequired'),
  };
  const showServerError = useServerErrors(form.setError, messages);
  const submit = form.handleSubmit((values) => {
    request.mutate({ ...values, locale }, { onError: showServerError });
  });
  const confirm = async (input: OtpCheckInput) => {
    await confirmEmail(input);
    notify.success(t('auth:companyCreated'), form.getValues('companyName'));
  };
  return {
    ...{ form, submit, messages, confirm },
    pending: request.isPending,
    /** Set once the code is on its way; going back keeps what was typed. */
    verification: request.data,
    startOver: request.reset,
  };
}
