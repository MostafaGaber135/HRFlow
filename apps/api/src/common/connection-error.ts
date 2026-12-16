// Readable text for a failed connection. Node reports a refused "localhost" as an AggregateError with an empty
// message, which would otherwise reach the log as nothing at all. const text = describeConnectionError(error);
function codeOf(error: Error): string {
  return 'code' in error && typeof error.code === 'string' ? error.code : '';
}

export function describeConnectionError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  if (error.message) return error.message;
  const causes = error instanceof AggregateError ? (error.errors as unknown[]) : [];
  const details = causes.map(describeConnectionError).filter(Boolean);
  return details.join('; ') || codeOf(error) || error.name;
}

/** Host and port only: these addresses may carry a user name and password, which must not reach a log. */
export function hostOf(address: string): string {
  return new URL(address).host;
}
