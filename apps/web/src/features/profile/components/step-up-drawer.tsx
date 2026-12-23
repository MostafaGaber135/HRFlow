// A sensitive change in two steps: the current password (with whatever the change itself needs, e.g. a new password),
// then the code mailed to the account's own address. Only the code step performs the change, so knowing the password
// is never enough. <StepUpDrawer action="sign_out_others" title=… onDone=… perform={(proof) => …} />.
import { zodResolver } from '@hookform/resolvers/zod';
import {
  currentPasswordSchema,
  type OtpChallenge,
  type StepUpAction,
  type StepUpProof,
} from '@hrflow/shared';
import { useMutation } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { useLocale } from '@/app/providers/locale-provider';
import { Drawer } from '@/components/ui/drawer';
import { Field } from '@/components/ui/field';
import { PasswordInput } from '@/components/ui/password-input';
import { EmailCodeStep } from '@/features/auth/components/email-code-step';
import { fieldMessage } from '@/features/auth/field-message';
import { useServerErrors } from '@/features/auth/hooks/use-server-errors';
import { requestStepUp } from '../api/profile-api';
import { FormDrawer } from './form-drawer';

const passwordOnlySchema = z.object({ currentPassword: currentPasswordSchema });
type PasswordOnly = z.infer<typeof passwordOnlySchema>;

interface CodeDrawerProps {
  title: string;
  challenge: OtpChallenge;
  verify: (proof: StepUpProof) => Promise<unknown>;
  onBack: () => void;
  onClose: () => void;
}

/** Step two: the code from the account's mailbox. `verify` performs the change with it. */
export function StepUpCodeDrawer({ title, challenge, verify, onBack, onClose }: CodeDrawerProps) {
  const { t } = useTranslation(['profile', 'common']);
  return (
    <Drawer
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={title}
      closeLabel={t('common:close')}
    >
      <p className="m-0 mb-4 text-ink-muted">{t('stepUpCodeSent')}</p>
      <EmailCodeStep
        challenge={challenge}
        verify={verify}
        onBack={onBack}
        backLabel={t('backToPassword')}
      />
    </Drawer>
  );
}

/** Asks for the code with the current password; WRONG_PASSWORD lands under the password field. */
export function useStepUpRequest<Values extends PasswordOnly>(
  action: StepUpAction,
  form: UseFormReturn<Values>,
  messages: Partial<Record<keyof Values & string, string>>,
) {
  const { locale } = useLocale();
  const [challenge, setChallenge] = useState<OtpChallenge | null>(null);
  const request = useMutation({ mutationFn: requestStepUp, onSuccess: setChallenge });
  const showServerError = useServerErrors(form.setError, messages as never);
  const ask = (currentPassword: string) => {
    request.mutate({ action, currentPassword, locale }, { onError: showServerError });
  };
  return {
    challenge,
    ask,
    pending: request.isPending,
    back: () => {
      setChallenge(null);
    },
  };
}

interface PasswordFieldProps<Values extends PasswordOnly> {
  form: UseFormReturn<Values>;
  message: string;
  /** "new-password" keeps a password manager from filling the box, and the one before it, by itself. */
  autoComplete?: 'current-password' | 'new-password';
}

export function CurrentPasswordField<Values extends PasswordOnly>({
  form,
  message,
  autoComplete = 'current-password',
}: PasswordFieldProps<Values>) {
  const { t } = useTranslation('profile');
  const typed = form as unknown as UseFormReturn<PasswordOnly>;
  return (
    <Field
      label={t('currentPassword')}
      required
      error={fieldMessage(typed.formState.errors.currentPassword, message)}
    >
      {(control) => (
        <PasswordInput
          {...control}
          {...typed.register('currentPassword')}
          autoComplete={autoComplete}
        />
      )}
    </Field>
  );
}

interface StepUpDrawerProps {
  action: StepUpAction;
  title: string;
  /** Performs the change with the code; its failure is shown under the code boxes. */
  perform: (proof: StepUpProof) => Promise<unknown>;
  onClose: () => void;
  /** Shown above the password field. */
  intro?: ReactNode;
}

/** The password-only case: signing devices out. */
export function StepUpDrawer({ action, title, perform, onClose, intro }: StepUpDrawerProps) {
  const { t } = useTranslation(['profile', 'validation']);
  const form = useForm<PasswordOnly>({
    resolver: zodResolver(passwordOnlySchema),
    defaultValues: { currentPassword: '' },
  });
  const message = t('validation:passwordRequired');
  const step = useStepUpRequest(action, form, { currentPassword: message });
  if (step.challenge)
    return (
      <StepUpCodeDrawer
        title={title}
        challenge={step.challenge}
        verify={perform}
        onBack={step.back}
        onClose={onClose}
      />
    );
  return (
    <FormDrawer
      title={title}
      submitLabel={t('sendCode')}
      pending={step.pending}
      onSubmit={form.handleSubmit(({ currentPassword }) => {
        step.ask(currentPassword);
      })}
      onClose={onClose}
    >
      {intro}
      <p className="m-0 text-body-sm text-ink-muted">{t('stepUpHelp')}</p>
      <CurrentPasswordField form={form} message={message} />
    </FormDrawer>
  );
}
