// The sentence for any failure, in the current language; a "too many" answer also says how long to wait.
// const errorText = useErrorText(); notify.danger(errorText(error)).
import { useTranslation } from 'react-i18next';
import { ApiRequestError } from './api-client';
import { errorKey } from './known-error';

const SECONDS_PER_MINUTE = 60;

export function useErrorText(): (error: unknown) => string {
  const { t } = useTranslation(['errors', 'common']);
  return (error) => {
    const text = t(errorKey(error));
    const seconds = error instanceof ApiRequestError ? error.retryAfterSeconds : undefined;
    if (seconds === undefined) return text;
    // Rounded up: trying again when the time shown is over must work.
    const wait =
      seconds < SECONDS_PER_MINUTE
        ? t('common:tryAgainSeconds', { count: seconds })
        : t('common:tryAgainMinutes', { count: Math.ceil(seconds / SECONDS_PER_MINUTE) });
    return `${text}. ${wait}`;
  };
}
