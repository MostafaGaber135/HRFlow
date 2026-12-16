// Changing the address: the new one with the current password, then the code sent to it. Nothing changes before
// the code is confirmed; the old address is told afterwards.
import { zodResolver } from '@hookform/resolvers/zod';
import { emailChangeSchema, type OtpChallenge, type OtpCheckInput } from '@hrflow/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { useLocale } from '@/app/providers/locale-provider';
import { Drawer } from '@/components/ui/drawer';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { notify } from '@/components/ui/toast';
import { EmailCodeStep } from '@/features/auth/components/email-code-step';
import { fieldMessage } from '@/features/auth/field-message';
import { useServerErrors } from '@/features/auth/hooks/use-server-errors';
import { useSessionStore } from '@/features/auth/session-store';
import { isolateLtr, isolateNumbers } from '@/lib/bidi';
import { confirmEmailChange, requestEmailChange } from '../api/profile-api';
import { FormDrawer } from './form-drawer';

const formSchema = emailChangeSchema.omit({ locale: true });

function useEmailForm(onSent: (challenge: OtpChallenge) => void) {
  const { t } = useTranslation('validation');
  const { locale } = useLocale();
  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { email: '', currentPassword: '' },
  });
  const request = useMutation({ mutationFn: requestEmailChange, onSuccess: onSent });
  const messages = { email: t('emailInvalid'), currentPassword: t('passwordRequired') };
  const showServerError = useServerErrors(form.setError, messages);
  const submit = form.handleSubmit((values) => {
    request.mutate({ ...values, locale }, { onError: showServerError });
  });
  return { form, submit, messages, pending: request.isPending };
}

function EmailFields({ form, messages }: ReturnType<typeof useEmailForm>) {
  const { t } = useTranslation('profile');
  const { errors } = form.formState;
  return (
    <>
      <Field
        label={t('newEmail')}
        help={t('newEmailHelp')}
        error={fieldMessage(errors.email, messages.email)}
      >
        {(control) => (
          <Input
            {...control}
            {...form.register('email')}
            type="email"
            dir="ltr"
            autoComplete="off"
          />
        )}
      </Field>
      <Field
        label={t('currentPassword')}
        error={fieldMessage(errors.currentPassword, messages.currentPassword)}
      >
        {(control) => (
          <PasswordInput
            {...control}
            {...form.register('currentPassword')}
            autoComplete="current-password"
          />
        )}
      </Field>
    </>
  );
}

interface ConfirmDrawerProps {
  email: string;
  challenge: OtpChallenge;
  onBack: () => void;
  onClose: () => void;
}

function ConfirmDrawer({ email, challenge, onBack, onClose }: ConfirmDrawerProps) {
  const { t } = useTranslation(['profile', 'auth', 'common']);
  const queryClient = useQueryClient();
  const verify = async (input: OtpCheckInput) => {
    await confirmEmailChange(input);
    useSessionStore.getState().updateUser({ email });
    void queryClient.invalidateQueries();
    notify.success(t('emailChanged'), isolateLtr(email));
    onClose();
  };
  return (
    <Drawer
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={t('auth:checkEmailTitle')}
      closeLabel={t('common:close')}
    >
      <p className="m-0 mb-4 text-ink-muted">
        {isolateNumbers(t('auth:codeSent', { email: isolateLtr(email) }))}
      </p>
      <EmailCodeStep
        challenge={challenge}
        verify={verify}
        onBack={onBack}
        backLabel={t('auth:changeEmail')}
      />
    </Drawer>
  );
}

export function EmailDrawer({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation(['profile', 'auth']);
  const [challenge, setChallenge] = useState<OtpChallenge | null>(null);
  const state = useEmailForm(setChallenge);
  if (challenge)
    return (
      <ConfirmDrawer
        email={state.form.getValues('email')}
        challenge={challenge}
        onBack={() => {
          setChallenge(null);
        }}
        onClose={onClose}
      />
    );
  return (
    <FormDrawer
      title={t('changeEmail')}
      submitLabel={t('auth:sendCode')}
      pending={state.pending}
      onSubmit={state.submit}
      onClose={onClose}
    >
      <EmailFields {...state} />
    </FormDrawer>
  );
}
