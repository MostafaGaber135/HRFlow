// Applies the API's HTTP hardening to a Nest app: prefix, helmet (CSP, HSTS in production), strict CORS,
// body size limits, cookies and the single exception filter. main.ts and integration tests both call it.
import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import type { Environment } from '../config/environment.js';
import { GlobalExceptionFilter } from '../common/global-exception.filter.js';

export const API_PREFIX = 'api';
/** Auth and future JSON forms are small; uploads (Phase 6) get their own limit on their own route. */
export const JSON_BODY_LIMIT = '100kb';
const HSTS_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;
const CORS_PREFLIGHT_CACHE_SECONDS = 600;

/** The API only returns JSON, so the strictest CSP applies: it may load nothing and be framed by no one. */
function securityHeaders(environment: Environment) {
  return helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'none'"],
        formAction: ["'none'"],
      },
    },
    hsts:
      environment.NODE_ENV === 'production'
        ? { maxAge: HSTS_MAX_AGE_SECONDS, includeSubDomains: true }
        : false,
    crossOriginResourcePolicy: { policy: 'same-site' },
    referrerPolicy: { policy: 'no-referrer' },
  });
}

export function configureApp(app: INestApplication, environment: Environment): void {
  const expressApp = app as NestExpressApplication;
  expressApp.set('trust proxy', environment.TRUST_PROXY_HOPS);
  expressApp.disable('x-powered-by');
  expressApp.setGlobalPrefix(API_PREFIX);
  expressApp.use(securityHeaders(environment));
  expressApp.enableCors({
    origin: environment.CORS_ALLOWED_ORIGINS,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
    maxAge: CORS_PREFLIGHT_CACHE_SECONDS,
  });
  expressApp.useBodyParser('json', { limit: JSON_BODY_LIMIT });
  expressApp.use(cookieParser());
  expressApp.useGlobalFilters(new GlobalExceptionFilter());
}
