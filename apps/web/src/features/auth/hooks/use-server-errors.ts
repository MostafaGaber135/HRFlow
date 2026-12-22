// Shows an API failure on a form (auth, employee drawer): field problems under their fields, everything else as an error toast.
// const showServerError = useServerErrors(form.setError, FIELD_MESSAGES); mutation.mutate(values, { onError: showServerError }).
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { notify } from '@/components/ui/toast';
import { ApiRequestError } from '@/lib/api-client';
import { useErrorText } from '@/lib/use-error-text';
import { SERVER_ERROR_TYPE } from '../field-message';

export function useServerErrors<Values extends FieldValues>(
  setError: UseFormSetError<Values>,
  fieldMessages: Partial<Record<Path<Values>, string>>,
) {
  const { t } = useTranslation('errors');
  const errorText = useErrorText();
  return (error: unknown) => {
    const apiError = error instanceof ApiRequestError ? error : undefined;
    if (apiError?.code === 'EMAIL_TAKEN') {
      setError('email' as Path<Values>, { type: SERVER_ERROR_TYPE, message: t('EMAIL_TAKEN') });
      return;
    }
    if (apiError?.code === 'WRONG_PASSWORD') {
      const message = t('WRONG_PASSWORD');
      setError('currentPassword' as Path<Values>, { type: SERVER_ERROR_TYPE, message });
      return;
    }
    const fields = Object.keys(apiError?.fields ?? {}).filter(
      (field) => field in fieldMessages,
    ) as Path<Values>[];
    if (fields.length > 0) {
      for (const field of fields)
        setError(field, { type: SERVER_ERROR_TYPE, message: fieldMessages[field] });
      return;
    }
    notify.danger(errorText(error));
  };
}
