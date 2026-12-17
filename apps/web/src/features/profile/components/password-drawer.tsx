// Changing the password: the current one and the new one, then a code from the account's own mailbox. The other
// devices are signed out; this one stays.
import { zodResolver } from '@hookform/resolvers/zod';
import type { UseFormReturn } from 'react-hook-form';
import { passwordChangeSchema } from '@hrflow/shared';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { useLocale } from '@/app/providers/locale-provider';
import { NewPasswordField } from '@/components/ui/new-password-field';
import { notify } from '@/components/ui/toast';
import { fieldMessage } from '@/features/auth/field-message';
import { useChangePassword } from '../api/profile-api';
import { FormDrawer } from './form-drawer';
import { CurrentPasswordField, StepUpCodeDrawer, useStepUpRequest } from './step-up-drawer';

const formSchema = passwordChangeSchema.omit({ locale: true, stepUp: true });
type Values = z.infer<typeof formSchema>;

interface FieldsProps {
  form: UseFormReturn<Values>;
  messages: Record<keyof Values, string>;
}

function PasswordFields({ form, messages }: FieldsProps) {
  const { t } = useTranslation(['profile', 'auth']);
  return (
    <>
      <p className="m-0 text-body-sm text-ink-muted">{t('stepUpHelp')}</p>
      <CurrentPasswordField form={form} message={messages.currentPassword} />
      <NewPasswordField
        label={t('auth:newPassword')}
        error={fieldMessage(form.formState.errors.newPassword, messages.newPassword)}
        password={form.watch('newPassword')}
        {...form.register('newPassword')}
      />
    </>
  );
}

const usePasswordForm = () =>
  useForm<Values>({
    resolver: zodResolver(formSchema),
    defaultValues: { currentPassword: '', newPassword: '' },
  });

export function PasswordDrawer({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation(['profile', 'auth', 'validation']);
  const { locale } = useLocale();
  const form = usePasswordForm();
  const messages = {
    currentPassword: t('validation:passwordRequired'),
    newPassword: t('validation:passwordWeak'),
  };
  const step = useStepUpRequest('change_password', form, messages);
  const change = useChangePassword();
  if (step.challenge)
    return (
      <StepUpCodeDrawer
        title={t('changePassword')}
        challenge={step.challenge}
        onBack={step.back}
        onClose={onClose}
        verify={async (stepUp) => {
          await change({ ...form.getValues(), locale, stepUp });
          notify.success(t('passwordChanged'), t('passwordChangedDetail'));
          onClose();
        }}
      />
    );
  return (
    <FormDrawer
      title={t('changePassword')}
      submitLabel={t('sendCode')}
      pending={step.pending}
      onSubmit={form.handleSubmit(({ currentPassword }) => {
        step.ask(currentPassword);
      })}
      onClose={onClose}
    >
      <PasswordFields form={form} messages={messages} />
    </FormDrawer>
  );
}
