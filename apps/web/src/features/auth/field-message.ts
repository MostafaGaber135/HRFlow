// Picks the text under a form field: server errors carry their own translated text, client (Zod) errors use
// the design's message for that field, because Zod's built-in messages are English-only.
import type { FieldError } from 'react-hook-form';

export const SERVER_ERROR_TYPE = 'server';

export function fieldMessage(
  error: FieldError | undefined,
  designMessage: string,
): string | undefined {
  if (!error) return undefined;
  return error.type === SERVER_ERROR_TYPE && error.message ? error.message : designMessage;
}
