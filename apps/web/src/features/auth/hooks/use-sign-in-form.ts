// Form state and submit for sign-in: React Hook Form validated by the shared signInSchema, messages from
// the design's copy, server failures mapped by useServerErrors.
import { zodResolver } from '@hookform/resolvers/zod';
import { signInSchema, type SignInInput } from '@hrflow/shared';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useSignIn } from './use-auth-actions';
import { useServerErrors } from './use-server-errors';

export function useSignInForm(redirect?: string, initialEmail = '') {
  const { t } = useTranslation('validation');
  const form = useForm<SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: initialEmail, password: '', remember: true },
  });
  const signIn = useSignIn(redirect);
  const showServerError = useServerErrors(form.setError, {
    email: t('emailInvalid'),
    password: t('passwordRequired'),
  });
  const submit = form.handleSubmit((values) => {
    signIn.mutate(values, { onError: showServerError });
  });
  const messages = { email: t('emailInvalid'), password: t('passwordRequired') };
  return { form, submit, pending: signIn.isPending, messages };
}
