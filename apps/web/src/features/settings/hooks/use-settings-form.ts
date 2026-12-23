// The settings form: only the parts this person may manage, checked by the shared schema, saved together.
import { zodResolver } from '@hookform/resolvers/zod';
import {
  updateCompanySettingsSchema,
  type CompanySettings,
  type LeavePolicy,
  type UpdateCompanySettings,
} from '@hrflow/shared';
import { useForm, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { notify } from '@/components/ui/toast';
import { useUnsavedChanges } from '@/features/unsaved-changes/use-unsaved-changes';
import { useErrorText } from '@/lib/use-error-text';
import { useSaveCompanySettings } from '../api/settings-api';

export type SettingsForm = UseFormReturn<UpdateCompanySettings>;

/** The baseline version is the server's record of what the policy was checked against, not a setting. */
function withoutVersion({
  baselineVersion: _version,
  ...policy
}: NonNullable<CompanySettings['leavePolicy']>): LeavePolicy {
  return policy;
}

function toFormValues({ workplace, leavePolicy }: CompanySettings): UpdateCompanySettings {
  return {
    ...(workplace ? { workplace } : {}),
    ...(leavePolicy ? { leavePolicy: withoutVersion(leavePolicy) } : {}),
  };
}

export function useSettingsForm(settings: CompanySettings) {
  const { t } = useTranslation(['settings', 'errors']);
  const errorText = useErrorText();
  const save = useSaveCompanySettings();
  const form: SettingsForm = useForm<UpdateCompanySettings>({
    resolver: zodResolver(updateCompanySettingsSchema),
    defaultValues: toFormValues(settings),
  });
  useUnsavedChanges(form.formState.isDirty);
  const submit = form.handleSubmit((values) => {
    save.mutate(values, {
      onSuccess: (saved) => {
        form.reset(toFormValues(saved));
        notify.success(t('saved'), t('savedDetail'));
      },
      onError: (error) => {
        notify.danger(errorText(error));
      },
    });
  });
  return { form, submit, saving: save.isPending };
}
