// Validates the ?redirect= target after sign-in so it can only point inside the app (no open redirect).
// safeRedirectPath('/requests') -> '/requests'; '//evil.example' or 'https://…' -> undefined.
const INTERNAL_PATH = /^\/(?!\/)[\w\-/]*$/;

export function safeRedirectPath(value: unknown): string | undefined {
  return typeof value === 'string' && INTERNAL_PATH.test(value) && !value.startsWith('/login')
    ? value
    : undefined;
}
