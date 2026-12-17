// Changing the password: the current one, then the new one. The other devices are signed out; this one stays.
import { zodResolver } from '@hookform/resolvers/zod';
import { passwordChangeSchema } from '@hrflow/shared';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { useLocale } from '@/app/providers/locale-provider';
import { Field } from '@/components/ui/field';
import { NewPasswordField } from '@/components/ui/new-password-field';
import { PasswordInput } from '@/components/ui/password-input';
import { notify } from '@/components/ui/toast';
import { fieldMessage } from '@/features/auth/field-message';
import { useServerErrors } from '@/features/auth/hooks/use-server-errors';
import { useChangePassword } from '../api/profile-api';
import { FormDrawer } from './form-drawer';

const formSchema = passwordChangeSchema.omit({ locale: true });

function usePasswordForm(onDone: () => void) {
  const { t } = useTranslation(['profile', 'validation']);
  const { locale } = useLocale();
  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { currentPassword: '', newPassword: '' },
  });
  const change = useChangePassword();
  const messages = {
    currentPassword: t('validation:passwordRequired'),
    newPassword: t('validation:passwordWeak'),
  };
  const showServerError = useServerErrors(form.setError, messages);
  const submit = form.handleSubmit((values) => {
    change.mutate(
      { ...values, locale },
      {
        onSuccess: () => {
          notify.success(t('passwordChanged'), t('passwordChangedDetail'));
          onDone();
        },
        onError: showServerError,
      },
    );
  });
  return { form, submit, messages, pending: change.isPending };
}

function PasswordFields({ form, messages }: ReturnType<typeof usePasswordForm>) {
  const { t } = useTranslation(['profile', 'auth']);
  const { errors } = form.formState;
  return (
    <>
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
      <NewPasswordField
        label={t('auth:newPassword')}
        error={fieldMessage(errors.newPassword, messages.newPassword)}
        password={form.watch('newPassword')}
        {...form.register('newPassword')}
      />
    </>
  );
}

export function PasswordDrawer({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('profile');
  const state = usePasswordForm(onClose);
  return (
    <FormDrawer
      title={t('changePassword')}
      submitLabel={t('changePassword')}
      pending={state.pending}
      onSubmit={state.submit}
      onClose={onClose}
    >
      <PasswordFields {...state} />
    </FormDrawer>
  );
}
