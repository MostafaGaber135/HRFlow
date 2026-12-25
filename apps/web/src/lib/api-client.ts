// Fetch wrapper for /api: JSON (or a multipart form) in, JSON or a file out, the in-memory access token, the CSRF header, one silent refresh
// on an expired token, and failures as ApiRequestError carrying the shared error code.
import {
  apiErrorSchema,
  AUTH_COOKIE_NAMES,
  CSRF_HEADER_NAME,
  type ApiErrorCode,
} from '@hrflow/shared';
import type { z } from 'zod';
import { apiMaySleep, throughWakeUp } from './wake-up';

export const API_BASE = '/api';
const HTTP_UNAUTHORIZED = 401;
const HTTP_NO_CONTENT = 204;

export type ClientErrorCode = ApiErrorCode | 'NETWORK';

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: ClientErrorCode,
    readonly fields?: Record<string, string>,
    /** On a 429: how long the server wants us to wait. */
    readonly retryAfterSeconds?: number,
    /** On HOLIDAY_CHANGES_LEAVE: how many people's approved leave would change. */
    readonly people?: number,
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
  const headers = new Headers({
    Accept: 'application/json',
    // The language on screen, which can differ from the browser's.
    'Accept-Language': document.documentElement.lang,
  });
  // The browser writes a form's own Content-Type, with its boundary.
  if (body !== undefined && !(body instanceof FormData))
    headers.set('Content-Type', 'application/json');
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  const csrf = readCsrfCookie();
  if (csrf) headers.set(CSRF_HEADER_NAME, csrf);
  return headers;
}

function encodeBody(body: unknown): BodyInit | undefined {
  if (body === undefined) return undefined;
  return body instanceof FormData ? body : JSON.stringify(body);
}

async function send(
  path: string,
  method: string,
  body: unknown,
  accessToken: string | undefined,
): Promise<Response> {
  const request = () =>
    fetch(`${API_BASE}${path}`, {
      method,
      headers: headersFor(body, accessToken),
      body: encodeBody(body),
      credentials: 'same-origin',
    });
  try {
    return await (apiMaySleep() ? throughWakeUp(request, method === 'GET') : request());
  } catch {
    throw new ApiRequestError(0, 'NETWORK');
  }
}

async function errorFrom(response: Response): Promise<ApiRequestError> {
  const parsed = apiErrorSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) return new ApiRequestError(response.status, 'INTERNAL');
  const { code, fields, retryAfterSeconds, people } = parsed.data;
  return new ApiRequestError(response.status, code, fields, retryAfterSeconds, people);
}

/** Sends the request, renewing an expired token once; throws ApiRequestError for any failure. */
async function requestOk(
  path: string,
  method: string,
  body: unknown,
  authenticated: boolean,
): Promise<Response> {
  const token = authenticated ? tokenSource.accessToken() : undefined;
  let response = await send(path, method, body, token);
  if (authenticated && response.status === HTTP_UNAUTHORIZED) {
    const renewed = await tokenSource.refresh();
    if (renewed) response = await send(path, method, body, renewed);
  }
  if (!response.ok) throw await errorFrom(response);
  return response;
}

export async function apiRequest<Schema extends z.ZodType | undefined = undefined>(
  path: string,
  options: ApiRequestOptions<Schema> = {},
): Promise<Result<Schema>> {
  const { method = 'GET', body, schema, authenticated = true } = options;
  const response = await requestOk(path, method, body, authenticated);
  if (response.status === HTTP_NO_CONTENT || !schema) return undefined as Result<Schema>;
  return schema.parse(await response.json()) as Result<Schema>;
}

/** Fetches a private file; a plain link could not carry the access token. */
export async function apiDownload(path: string): Promise<Blob> {
  return (await requestOk(path, 'GET', undefined, true)).blob();
}
