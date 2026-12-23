// The public demo (docs/DEMO.md): whether this server is one, and the one-click sign-in. Off almost everywhere.
import {
  demoStatusSchema,
  sessionSchema,
  type DemoRole,
  type DemoSignInInput,
  type Session,
} from '@hrflow/shared';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/api-client';

/** False until the server says otherwise: the sign-in page is complete without the demo. */
export function useDemoEnabled(): boolean {
  const query = useQuery({
    queryKey: ['demo-status'],
    queryFn: () => apiRequest('/demo', { schema: demoStatusSchema, authenticated: false }),
    staleTime: Infinity,
    retry: false,
  });
  return query.data?.enabled ?? false;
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
