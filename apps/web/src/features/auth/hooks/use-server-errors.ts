// Shows an API failure on a form (auth, employee drawer): field problems under their fields, everything else as an error toast.
// const showServerError = useServerErrors(form.setError, FIELD_MESSAGES); mutation.mutate(values, { onError: showServerError }).
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { notify } from '@/components/ui/toast';
import { ApiRequestError } from '@/lib/api-client';
import { SERVER_ERROR_TYPE } from '../field-message';

type ErrorKey =
  | 'INVALID_CREDENTIALS'
  | 'ACCOUNT_LOCKED'
  | 'PASSWORD_RESET_REQUIRED'
  | 'RATE_LIMITED'
  | 'EMAIL_TAKEN'
  | 'SESSION_EXPIRED'
  | 'NETWORK'
  | 'FORBIDDEN'
  | 'CANNOT_CHANGE_SELF'
  | 'GENERIC';
const TOAST_CODES = new Set<string>([
  'INVALID_CREDENTIALS',
  'ACCOUNT_LOCKED',
  'PASSWORD_RESET_REQUIRED',
  'RATE_LIMITED',
  'SESSION_EXPIRED',
  'NETWORK',
  'FORBIDDEN',
  'CANNOT_CHANGE_SELF',
]);

export function useServerErrors<Values extends FieldValues>(
  setError: UseFormSetError<Values>,
  fieldMessages: Partial<Record<Path<Values>, string>>,
) {
  const { t } = useTranslation('errors');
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
    const key: ErrorKey =
      apiError && TOAST_CODES.has(apiError.code) ? (apiError.code as ErrorKey) : 'GENERIC';
    notify.danger(t(key));
  };
}
