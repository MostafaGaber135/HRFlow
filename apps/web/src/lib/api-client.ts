// Fetch wrapper for /api: JSON in and out, the in-memory access token, the CSRF header, one silent refresh
// on an expired token, and failures as ApiRequestError carrying the shared error code.
import {
  apiErrorSchema,
  AUTH_COOKIE_NAMES,
  CSRF_HEADER_NAME,
  type ApiErrorCode,
} from '@hrflow/shared';
import type { z } from 'zod';

export const API_BASE = '/api';
const HTTP_UNAUTHORIZED = 401;
const HTTP_NO_CONTENT = 204;

export type ClientErrorCode = ApiErrorCode | 'NETWORK';

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: ClientErrorCode,
    readonly fields?: Record<string, string>,
  ) {
    super(code);
    this.name = 'ApiRequestError';
  }
}

export interface ApiRequestOptions<Schema extends z.ZodType | undefined> {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  schema?: Schema;
  /** Send the access token and retry once after a refresh. False for the auth endpoints themselves. */
  authenticated?: boolean;
}

type Result<Schema> = Schema extends z.ZodType ? z.infer<Schema> : undefined;

interface TokenSource {
  accessToken: () => string | undefined;
  /** Returns a fresh access token, or undefined when the session is over. */
  refresh: () => Promise<string | undefined>;
}

let tokenSource: TokenSource = {
  accessToken: () => undefined,
  refresh: () => Promise.resolve(undefined),
};

/** Wired once by the auth feature so this module does not depend on it. */
export function connectTokenSource(source: TokenSource): void {
  tokenSource = source;
}

export function readCsrfCookie(): string | undefined {
  const prefix = `${AUTH_COOKIE_NAMES.csrfToken}=`;
  return document.cookie
    .split('; ')
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
}

function headersFor(body: unknown, accessToken: string | undefined): Headers {
  const headers = new Headers({ Accept: 'application/json' });
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  const csrf = readCsrfCookie();
  if (csrf) headers.set(CSRF_HEADER_NAME, csrf);
  return headers;
}

async function send(
  path: string,
  method: string,
  body: unknown,
  accessToken: string | undefined,
): Promise<Response> {
  try {
    return await fetch(`${API_BASE}${path}`, {
      method,
      headers: headersFor(body, accessToken),
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiRequestError(0, 'NETWORK');
  }
}

async function errorFrom(response: Response): Promise<ApiRequestError> {
  const parsed = apiErrorSchema.safeParse(await response.json().catch(() => null));
  return parsed.success
    ? new ApiRequestError(response.status, parsed.data.code, parsed.data.fields)
    : new ApiRequestError(response.status, 'INTERNAL');
}

export async function apiRequest<Schema extends z.ZodType | undefined = undefined>(
  path: string,
  options: ApiRequestOptions<Schema> = {},
): Promise<Result<Schema>> {
  const { method = 'GET', body, schema, authenticated = true } = options;
  let response = await send(
    path,
    method,
    body,
    authenticated ? tokenSource.accessToken() : undefined,
  );
  if (authenticated && response.status === HTTP_UNAUTHORIZED) {
    const renewed = await tokenSource.refresh();
    if (renewed) response = await send(path, method, body, renewed);
  }
  if (!response.ok) throw await errorFrom(response);
  if (response.status === HTTP_NO_CONTENT || !schema) return undefined as Result<Schema>;
  return schema.parse(await response.json()) as Result<Schema>;
}
