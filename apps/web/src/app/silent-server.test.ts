// The live build (VITE_API_SLEEPS) and a server that does not answer: the guards wait a minute and then say so. They do
// not take silence for "signed out", which only an answer can say.
import { createRootRoute, isRedirect, type AnyRoute } from '@tanstack/react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const MINUTE = 60_000;
const NO_MAIL = { enabled: true, ready: true, accountMail: false };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

interface RouteChecks {
  path?: string;
  id?: string;
  beforeLoad?: (visit: unknown) => unknown;
}

let answer: (path: string) => Promise<Response>;
/** Each guarded page's own check, by its address. */
let guards: Map<string, () => Promise<unknown>>;

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  vi.stubEnv('VITE_API_SLEEPS', 'true');
  vi.stubGlobal('fetch', (path: string) => answer(path));
  const routes = await import('./routes');
  const root = createRootRoute();
  const guarded: readonly AnyRoute[] = [
    ...routes.createAuthRoutes(root),
    ...routes.createPasswordRoutes(root),
    routes.createAppLayoutRoute(root),
  ];
  guards = new Map(
    guarded.map(({ options }) => {
      const { path, id = '', beforeLoad } = options as RouteChecks;
      const visit = { location: { hash: '', pathname: '/home' } };
      return [path ?? id, () => Promise.resolve(visit).then(beforeLoad)];
    }),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

/** Where a guard sends the visitor, the name of what it throws, or 'opens'. */
async function outcomeOf(page: string): Promise<string> {
  try {
    await guards.get(page)?.();
    return 'opens';
  } catch (error) {
    if (isRedirect(error)) return `to ${String(error.options.to)}`;
    return error instanceof Error ? error.name : 'unknown';
  }
}

it.each(['/', '/login', '/signup', '/forgot-password', '/accept-invite', '/not-me', 'app'])(
  '%s says after a minute that nobody answered',
  async (page) => {
    answer = () => Promise.reject(new Error('down'));
    const outcome = vi.fn();
    void outcomeOf(page).then(outcome);
    await vi.advanceTimersByTimeAsync(MINUTE - 100);
    expect(outcome).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(outcome).toHaveBeenCalledExactlyOnceWith('NoAnswerError');
  },
);

it.each([401, 500])('an answer of %i still leads to sign-in, which then opens', async (status) => {
  answer = (path) => Promise.resolve(path === '/api/demo' ? json(NO_MAIL) : json({}, status));
  expect(await outcomeOf('app')).toBe('to /login');
  expect(await outcomeOf('/')).toBe('to /login');
  expect(await outcomeOf('/login')).toBe('opens');
});

it('sends pages that wait for an e-mail code to sign-in when the server sends none', async () => {
  answer = (path) => Promise.resolve(path === '/api/demo' ? json(NO_MAIL) : json({}, 401));
  for (const page of ['/signup', '/forgot-password', '/accept-invite', '/not-me'])
    expect(await outcomeOf(page), page).toBe('to /login');
});

it('asks a silent server once per request, not three times a minute long', async () => {
  const { queryClient } = await import('./query-client');
  answer = () => Promise.reject(new Error('down'));
  const { apiRequest } = await import('@/lib/api-client');
  const outcome = vi.fn();
  void queryClient
    .query({ queryKey: ['x'], queryFn: () => apiRequest('/x', { authenticated: false }) })
    .catch(outcome);
  await vi.advanceTimersByTimeAsync(MINUTE + 100);
  expect(outcome).toHaveBeenCalledOnce();
});
