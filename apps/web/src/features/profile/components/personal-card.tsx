// Picture, names and phone: what people change about themselves.
import { zodResolver } from '@hookform/resolvers/zod';
import { profileInputSchema, type Profile, type ProfileInput } from '@hrflow/shared';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useShownNames } from '@/features/demo/use-shown-names';
import { RequiredLegend } from '@/components/ui/required-legend';
import { PhoneField } from '@/components/ui/phone-field';
import { notify } from '@/components/ui/toast';
import { fieldMessage } from '@/features/auth/field-message';
import { useServerErrors } from '@/features/auth/hooks/use-server-errors';
import { SettingsCard } from '@/features/settings/components/settings-card';
import { useUnsavedChanges } from '@/features/unsaved-changes/use-unsaved-changes';
import { useSaveProfile } from '../api/profile-api';
import { PictureField } from './picture-field';
import { needsArabicHint } from '@/lib/arabic-name';

function usePersonalForm(profile: Profile) {
  const { t } = useTranslation(['profile', 'employees']);
  const form = useForm<ProfileInput>({
    resolver: zodResolver(profileInputSchema),
    values: { nameAr: profile.name.ar, nameEn: profile.name.en, phone: profile.phone ?? '' },
  });
  const save = useSaveProfile();
  /** The phone's text is empty: PhoneField names the chosen country in its own text. */
  const messages = {
    nameAr: t('employees:nameRequired'),
    nameEn: t('nameEnRequired'),
    phone: '',
  };
  const showServerError = useServerErrors(form.setError, messages);
  const submit = form.handleSubmit((values) => {
    save.mutate(values, {
      onSuccess: () => notify.success(t('saved')),
      onError: showServerError,
    });
  });
  useUnsavedChanges(form.formState.isDirty);
  return { form, submit, messages, saving: save.isPending };
}

type PersonalForm = ReturnType<typeof usePersonalForm>;

function PersonalFields({ form, messages }: Pick<PersonalForm, 'form' | 'messages'>) {
  const { t } = useTranslation(['employees', 'common']);
  const { errors } = form.formState;
  const shown = useShownNames();
  return (
    <div className="grid grid-cols-2 gap-4 max-phone:grid-cols-1">
      {shown.ar ? (
        <Field
          label={t('nameAr')}
          required
          help={needsArabicHint(form.watch('nameAr')) ? t('common:arabicNameHint') : undefined}
          error={fieldMessage(errors.nameAr, messages.nameAr)}
        >
          {(control) => <Input {...control} {...form.register('nameAr')} dir="rtl" />}
        </Field>
      ) : null}
      {shown.en ? (
        <Field label={t('nameEn')} required error={fieldMessage(errors.nameEn, messages.nameEn)}>
          {(control) => <Input {...control} {...form.register('nameEn')} dir="ltr" />}
        </Field>
      ) : null}
      <PhoneField control={form.control} name="phone" label={t('mobile')} />
    </div>
  );
}

export function PersonalCard({ profile }: { profile: Profile }) {
  const { t } = useTranslation('profile');
  const { locale } = useLocale();
  const { form, submit, messages, saving } = usePersonalForm(profile);
  return (
    <SettingsCard title={t('personal')}>
      <PictureField profile={profile} name={profile.name[locale]} />
      <form noValidate className="grid gap-4" onSubmit={(event) => void submit(event)}>
        <RequiredLegend />
        <PersonalFields form={form} messages={messages} />
        <div className="flex justify-end">
          <Button type="submit" disabled={saving || !form.formState.isDirty}>
            {t('save')}
          </Button>
        </div>
      </form>
    </SettingsCard>
  );
}
