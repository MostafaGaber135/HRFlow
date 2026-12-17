// Choosing a password without the old one, in four steps: address, code, new password, done. Saving it ends every
// session, also the one this browser may have, because the person signs in again with the new password.
import { zodResolver } from '@hookform/resolvers/zod';
import {
  forgotPasswordSchema,
  passwordResetSchema,
  type OtpChallenge,
  type ForgotPasswordInput,
  type OtpCheckInput,
  type PasswordResetInput,
} from '@hrflow/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { useLocale } from '@/app/providers/locale-provider';
import { notify } from '@/components/ui/toast';
import { ApiRequestError } from '@/lib/api-client';
import {
  confirmPasswordCode,
  requestInviteCode,
  requestPasswordCode,
  setPassword,
  signOut,
} from '../api/auth-api';
import { useSessionStore } from '../session-store';
import { announceSession } from '../session-tabs';
import { useServerErrors } from './use-server-errors';

type Step =
  | { name: 'email' }
  | { name: 'code'; challenge: OtpChallenge }
  | { name: 'password'; token: string }
  | { name: 'done' };

const emailFormSchema = forgotPasswordSchema.omit({ locale: true });
const passwordFormSchema = passwordResetSchema.omit({ locale: true });

/** An invite asks with its link's token: the address is the invited one and cannot be changed. */
function requestCode(inviteToken: string | undefined) {
  return (input: ForgotPasswordInput) =>
    inviteToken
      ? requestInviteCode({ token: inviteToken, locale: input.locale })
      : requestPasswordCode(input);
}

function useEmailForm(
  initialEmail: string,
  onSent: (challenge: OtpChallenge) => void,
  inviteToken: string | undefined,
) {
  const { t } = useTranslation('validation');
  const { locale } = useLocale();
  const form = useForm<z.infer<typeof emailFormSchema>>({
    resolver: zodResolver(emailFormSchema),
    defaultValues: { email: initialEmail },
  });
  const request = useMutation({ mutationFn: requestCode(inviteToken), onSuccess: onSent });
  const messages = { email: t('emailInvalid') };
  const showServerError = useServerErrors(form.setError, messages);
  const submit = form.handleSubmit((values) => {
    request.mutate({ ...values, locale }, { onError: showServerError });
  });
  return { form, submit, pending: request.isPending, messages };
}

async function saveAndSignOut(input: PasswordResetInput): Promise<void> {
  await setPassword(input);
  // Usually nobody is signed in here, and then there is nothing to end.
  await signOut().catch(() => undefined);
}

function usePasswordForm(token: string, onSaved: () => void, onExpired: () => void) {
  const { t } = useTranslation(['validation', 'errors']);
  const { locale } = useLocale();
  const form = useForm<z.infer<typeof passwordFormSchema>>({
    resolver: zodResolver(passwordFormSchema),
    values: { token, password: '' },
  });
  const save = useMutation({ mutationFn: saveAndSignOut, onSuccess: onSaved });
  const messages = { password: t('passwordWeak') };
  const showServerError = useServerErrors(form.setError, messages);
  const submit = form.handleSubmit((values) => {
    save.mutate(
      { ...values, locale },
      {
        onError: (error) => {
          if (!(error instanceof ApiRequestError && error.code === 'LINK_INVALID')) {
            showServerError(error);
            return;
          }
          notify.danger(t('errors:OTP_EXPIRED'));
          onExpired();
        },
      },
    );
  });
  return { form, submit, pending: save.isPending, messages };
}

export function usePasswordByCode(initialEmail: string, inviteToken?: string) {
  const [step, setStep] = useState<Step>({ name: 'email' });
  const queryClient = useQueryClient();
  const clearSession = useSessionStore((state) => state.clearSession);
  const startOver = () => {
    setStep({ name: 'email' });
  };
  const emailForm = useEmailForm(
    initialEmail,
    (challenge) => {
      setStep({ name: 'code', challenge });
    },
    inviteToken,
  );
  const passwordForm = usePasswordForm(
    step.name === 'password' ? step.token : '',
    () => {
      clearSession();
      announceSession(null);
      queryClient.clear();
      setStep({ name: 'done' });
    },
    startOver,
  );
  const verify = async (input: OtpCheckInput) => {
    const { token } = await confirmPasswordCode(input);
    setStep({ name: 'password', token });
  };
  return {
    step,
    startOver,
    emailForm,
    passwordForm,
    verify,
    email: emailForm.form.getValues('email'),
  };
}
