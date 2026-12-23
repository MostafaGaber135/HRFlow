// Per-request context (who is calling, for which company) held in AsyncLocalStorage.
// RequestContextMiddleware opens it for every request; AccessTokenGuard fills it after verifying the token.
import { AsyncLocalStorage } from 'node:async_hooks';

export interface RequestContext {
  userId?: string;
  companyId?: string;
  /** The caller is a visitor of the public demo (docs/DEMO.md). */
  demo?: boolean;
}

const storage = new AsyncLocalStorage<RequestContext>();

export function runWithRequestContext<Result>(context: RequestContext, work: () => Result): Result {
  return storage.run(context, work);
}

export function currentRequestContext(): RequestContext | undefined {
  return storage.getStore();
}

/** Always false while DEMO_MODE is off, and on public routes, which know no caller. */
export function isDemoRequest(): boolean {
  return storage.getStore()?.demo === true;
}

/** Fails closed: tenant-scoped queries outside an authenticated request are a bug, not an empty result. */
export function requireCompanyId(): string {
  const companyId = storage.getStore()?.companyId;
  if (!companyId)
    throw new Error(
      'Tenant context is missing: tenant data was queried outside an authenticated request',
    );
  return companyId;
}
