// Changing the address: the new one with the current password, then a code from the current mailbox (step-up), then
// the code sent to the new address. Nothing changes before that last code; the old address is told afterwards.
import { zodResolver } from '@hookform/resolvers/zod';
import { emailChangeSchema, type OtpChallenge, type OtpCheckInput } from '@hrflow/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { useLocale } from '@/app/providers/locale-provider';
import { Drawer } from '@/components/ui/drawer';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { notify } from '@/components/ui/toast';
import { EmailCodeStep } from '@/features/auth/components/email-code-step';
import { fieldMessage } from '@/features/auth/field-message';
import { useSessionStore } from '@/features/auth/session-store';
import { isolateLtr, isolateNumbers } from '@/lib/bidi';
import { confirmEmailChange, requestEmailChange } from '../api/profile-api';
import { FormDrawer } from './form-drawer';
import { CurrentPasswordField, StepUpCodeDrawer, useStepUpRequest } from './step-up-drawer';

const formSchema = emailChangeSchema.omit({ locale: true, stepUp: true });
type Values = z.infer<typeof formSchema>;

function useEmailForm() {
  const { t } = useTranslation('validation');
  const form = useForm<Values>({
    resolver: zodResolver(formSchema),
    defaultValues: { email: '', currentPassword: '' },
  });
  const messages = { email: t('emailInvalid'), currentPassword: t('passwordRequired') };
  const step = useStepUpRequest('change_email', form, messages);
  const submit = form.handleSubmit(({ currentPassword }) => {
    step.ask(currentPassword);
  });
  return { form, submit, messages, step };
}

function EmailFields({ form, messages }: ReturnType<typeof useEmailForm>) {
  const { t } = useTranslation('profile');
  const { errors } = form.formState;
  const current = useSessionStore((state) => state.session?.user.email ?? '');
  return (
    <>
      <p className="m-0 text-body-sm text-ink-muted">{t('changeEmailHelp')}</p>
      {/* Password managers look for the account name: here it is, so they leave the new address alone (BUG-B6). */}
      <input type="text" name="username" autoComplete="username" value={current} readOnly hidden />
      <Field
        label={t('newEmail')}
        required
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
      {/* Chrome treats the box before a saved password as the user name and fills both (BUG-B6). */}
      <CurrentPasswordField
        form={form}
        message={messages.currentPassword}
        autoComplete="new-password"
      />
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
  const { locale } = useLocale();
  const [challenge, setChallenge] = useState<OtpChallenge | null>(null);
  const state = useEmailForm();
  if (state.step.challenge && !challenge)
    return (
      <StepUpCodeDrawer
        title={t('changeEmail')}
        challenge={state.step.challenge}
        onBack={state.step.back}
        onClose={onClose}
        verify={async (stepUp) => {
          const values = state.form.getValues();
          setChallenge(await requestEmailChange({ ...values, locale, stepUp }));
        }}
      />
    );
  return (
    <NewAddressSteps
      state={state}
      challenge={challenge}
      setChallenge={setChallenge}
      onClose={onClose}
    />
  );
}

interface NewAddressStepsProps {
  state: ReturnType<typeof useEmailForm>;
  challenge: OtpChallenge | null;
  setChallenge: (challenge: OtpChallenge | null) => void;
  onClose: () => void;
}

/** The form, and after the step-up the code sent to the new address. */
function NewAddressSteps({ state, challenge, setChallenge, onClose }: NewAddressStepsProps) {
  const { t } = useTranslation(['profile', 'auth']);
  if (challenge)
    return (
      <ConfirmDrawer
        email={state.form.getValues('email')}
        challenge={challenge}
        onBack={() => {
          setChallenge(null);
          state.step.back();
        }}
        onClose={onClose}
      />
    );
  return (
    <FormDrawer
      title={t('changeEmail')}
      submitLabel={t('sendCode')}
      pending={state.step.pending}
      onSubmit={state.submit}
      onClose={onClose}
    >
      <EmailFields {...state} />
    </FormDrawer>
  );
}
