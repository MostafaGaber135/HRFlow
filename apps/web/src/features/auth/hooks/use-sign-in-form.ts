// Form state and submit for sign-in: React Hook Form validated by the shared signInSchema, messages from
// the design's copy, server failures mapped by useServerErrors.
import { zodResolver } from '@hookform/resolvers/zod';
import { signInSchema, type SignInInput } from '@hrflow/shared';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { signIn } from '../api/auth-api';
import { useConfirmEmail, useEnterApp } from './use-auth-actions';
import { useServerErrors } from './use-server-errors';

export function useSignInForm(redirect?: string, initialEmail = '') {
  const { t } = useTranslation('validation');
  const form = useForm<SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: initialEmail, password: '', remember: true },
  });
  const { locale } = useLocale();
  const enterApp = useEnterApp(redirect);
  const confirm = useConfirmEmail(redirect);
  const request = useMutation({ mutationFn: signIn });
  const showServerError = useServerErrors(form.setError, {
    email: t('emailInvalid'),
    password: t('passwordRequired'),
  });
  const submit = form.handleSubmit((values) => {
    request.mutate(
      { ...values, locale },
      {
        onSuccess: (result) => {
          if ('user' in result) enterApp(result);
        },
        onError: showServerError,
      },
    );
  });
  const messages = { email: t('emailInvalid'), password: t('passwordRequired') };
  // The password was right, but the address was never confirmed: the page asks for a code next.
  const verification =
    request.data && 'verification' in request.data ? request.data.verification : undefined;
  return {
    ...{ form, submit, messages, verification, confirm },
    pending: request.isPending,
    startOver: request.reset,
  };
}
