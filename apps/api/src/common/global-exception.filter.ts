// One exception filter for the whole API: every failure leaves as { error, code } with no stack trace.
// Registered in configureApp(); unexpected errors are logged server-side without the request body.
import {
  Catch,
  HttpException,
  HttpStatus,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { ApiError, ApiErrorCode } from '@hrflow/shared';
import type { Response } from 'express';
import { ApiException, messageOf, statusOf } from './api-exception.js';

const FIRST_SERVER_ERROR_STATUS = 500;
const TOO_MANY_REQUESTS: number = HttpStatus.TOO_MANY_REQUESTS;
/** For a 429 that did not come from our own limiter and so names no wait. */
const DEFAULT_RETRY_SECONDS = 60;

const CODE_BY_HTTP_STATUS: Partial<Record<number, ApiErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: 'VALIDATION_FAILED',
  [HttpStatus.UNAUTHORIZED]: 'UNAUTHENTICATED',
  [HttpStatus.FORBIDDEN]: 'FORBIDDEN',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
  [HttpStatus.METHOD_NOT_ALLOWED]: 'NOT_FOUND',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'PAYLOAD_TOO_LARGE',
  [HttpStatus.TOO_MANY_REQUESTS]: 'RATE_LIMITED',
};

interface ApiFailure {
  status: number;
  body: ApiError;
}

/** Body-parser errors (malformed JSON, too large) carry an HTTP status but are not HttpExceptions. */
function statusOfParserError(exception: unknown): number | undefined {
  if (typeof exception !== 'object' || exception === null || !('status' in exception))
    return undefined;
  const status = exception.status;
  return typeof status === 'number' ? status : undefined;
}

/** Every 429 says how long to wait, at least one second. */
function withWait(status: number, body: ApiError, retryAfterSeconds?: number): ApiFailure {
  if (status !== TOO_MANY_REQUESTS) return { status, body };
  const wait = Math.max(1, Math.ceil(retryAfterSeconds ?? DEFAULT_RETRY_SECONDS));
  return { status, body: { ...body, retryAfterSeconds: wait } };
}

export function toApiError(exception: unknown): ApiFailure {
  if (exception instanceof ApiException) {
    const body: ApiError = { error: messageOf(exception.code), code: exception.code };
    if (exception.fields) body.fields = exception.fields;
    if (exception.people !== undefined) body.people = exception.people;
    return withWait(statusOf(exception.code), body, exception.retryAfterSeconds);
  }
  const status =
    exception instanceof HttpException ? exception.getStatus() : statusOfParserError(exception);
  const code = status === undefined ? undefined : CODE_BY_HTTP_STATUS[status];
  if (status !== undefined && code) {
    return withWait(status, { error: messageOf(code), code });
  }
  return {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    body: { error: messageOf('INTERNAL'), code: 'INTERNAL' },
  };
}

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const { status, body } = toApiError(exception);
    if (status >= FIRST_SERVER_ERROR_STATUS) {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }
    if (body.retryAfterSeconds !== undefined)
      response.setHeader('Retry-After', String(body.retryAfterSeconds));
    response.status(status).json(body);
  }
}
