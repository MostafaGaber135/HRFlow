// Turns any failure into a key of the `errors` copy: the API's code when there is a sentence for it, else GENERIC.
// notify.danger(t(`errors:${errorKey(error)}`)).
import { en } from '@/i18n/locales/en';
import { ApiRequestError } from './api-client';

export type ErrorCopyKey = keyof typeof en.errors;

export function errorKey(error: unknown): ErrorCopyKey {
  const code = error instanceof ApiRequestError ? error.code : '';
  return code in en.errors ? (code as ErrorCopyKey) : 'GENERIC';
}
