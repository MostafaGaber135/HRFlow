// The public demo (docs/DEMO.md): whether this server is one, and the one-click sign-in. Off almost everywhere.
import {
  demoStatusSchema,
  sessionSchema,
  type DemoRole,
  type DemoSignInInput,
  type Session,
} from '@hrflow/shared';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';
import { apiMaySleep } from '@/lib/wake-up';

const NOT_READY_REFETCH_MS = 5_000;

export const demoStatusQuery = queryOptions({
  queryKey: ['demo-status'],
  queryFn: () => apiRequest('/demo', { schema: demoStatusSchema, authenticated: false }),
  staleTime: Infinity,
  retry: false,
  // Only a demo whose sample company is still being created says "not ready".
  refetchInterval: ({ state }) => (state.data?.ready === false ? NOT_READY_REFETCH_MS : false),
});

/** The sample company can be opened. False until the server says so: the sign-in page is complete without the demo. */
export function useDemoReady(): boolean {
  const { data } = useQuery(demoStatusQuery);
  return data?.enabled === true && data.ready !== false;
}

/**
 * Sign-up and "Forgot password?" work, which a demo without e-mail says no to. Until it answers they are shown, except
 * in a build for a free host, where they would only disappear again.
 */
export function useAccountMail(): boolean {
  const { data } = useQuery(demoStatusQuery);
  return data ? data.accountMail !== false : !apiMaySleep();
}

export function demoSignIn(role: DemoRole): Promise<Session> {
  const body: DemoSignInInput = { role };
  return apiRequest('/demo/sign-in', {
    method: 'POST',
    authenticated: false,
    body,
    schema: sessionSchema,
  });
}
