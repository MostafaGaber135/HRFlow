// One TanStack Query client for the app. Client errors (4xx) are not retried: they will not change on retry,
// and a retried 401 has already been through the silent refresh in apiRequest.
import { QueryClient } from '@tanstack/react-query';
import { ApiRequestError } from '@/lib/api-client';

const MAX_RETRIES = 2;
const FIRST_SERVER_ERROR_STATUS = 500;
const STALE_TIME_MS = 30_000;

function shouldRetry(failureCount: number, error: unknown): boolean {
  const clientError =
    error instanceof ApiRequestError &&
    error.status > 0 &&
    error.status < FIRST_SERVER_ERROR_STATUS;
  return !clientError && failureCount < MAX_RETRIES;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: shouldRetry, staleTime: STALE_TIME_MS },
    mutations: { retry: false },
  },
});
