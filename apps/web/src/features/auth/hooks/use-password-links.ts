// The two password-link actions: asking for a link by e-mail, and setting a password with one. Setting it also ends
// whatever session this browser had, because the person signs in again with the new password.
import { zodResolver } from '@hookform/resolvers/zod';
import {
  forgotPasswordSchema,
  passwordResetSchema,
  type ForgotPasswordInput,
  type PasswordResetInput,
} from '@hrflow/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { notify } from '@/components/ui/toast';
import { ApiRequestError } from '@/lib/api-client';
import { requestPasswordLink, setPassword, signOut } from '../api/auth-api';
import { useSessionStore } from '../session-store';
import { announceSession } from '../session-tabs';
import { useServerErrors } from './use-server-errors';

export function useForgotPasswordForm() {
  const { t } = useTranslation('validation');
  const form = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });
  const request = useMutation({ mutationFn: requestPasswordLink });
  const messages = { email: t('emailInvalid') };
  const showServerError = useServerErrors(form.setError, messages);
  const submit = form.handleSubmit((values) => {
    request.mutate(values, { onError: showServerError });
  });
  const sentTo = request.isSuccess ? request.variables.email : undefined;
  return { form, submit, pending: request.isPending, messages, sentTo };
}

function isLinkInvalid(error: unknown): boolean {
  return error instanceof ApiRequestError && error.code === 'LINK_INVALID';
}

async function setPasswordAndSignOut(input: PasswordResetInput): Promise<void> {
  await setPassword(input);
  // Usually nobody is signed in here, and then there is nothing to end.
  await signOut().catch(() => undefined);
}

export function useSetPasswordForm(token: string) {
  const { t } = useTranslation(['validation', 'auth']);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const clearSession = useSessionStore((state) => state.clearSession);
  const form = useForm<PasswordResetInput>({
    resolver: zodResolver(passwordResetSchema),
    values: { token, password: '' },
  });
  const save = useMutation({ mutationFn: setPasswordAndSignOut });
  const messages = { password: t('passwordTooShort') };
  const showServerError = useServerErrors(form.setError, messages);
  const submit = form.handleSubmit((values) => {
    save.mutate(values, {
      onSuccess: () => {
        clearSession();
        announceSession(null);
        queryClient.clear();
        notify.success(t('auth:passwordSaved'), t('auth:passwordSavedDetail'));
        void navigate({ to: '/login' });
      },
      onError: (error) => {
        if (!isLinkInvalid(error)) showServerError(error);
      },
    });
  });
  // A new link opened in the same tab must not inherit the old one's failure.
  const linkInvalid = isLinkInvalid(save.error) && save.variables?.token === token;
  return { form, submit, pending: save.isPending, messages, linkInvalid };
}
