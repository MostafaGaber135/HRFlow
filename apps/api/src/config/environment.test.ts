import { describe, expect, it } from 'vitest';
import { loadEnvironment } from './environment.js';

const validSource = {
  DATABASE_URL: 'postgresql://hrflow:hrflow@localhost:5432/hrflow',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  CORS_ALLOWED_ORIGINS: 'http://localhost:5173, http://127.0.0.1:5173',
  UPLOAD_DIR: './uploads',
};

describe('loadEnvironment', () => {
  it('parses a valid environment and applies defaults', () => {
    const environment = loadEnvironment(validSource);
    expect(environment.API_PORT).toBe(3000);
    expect(environment.ACCESS_TOKEN_TTL_SECONDS).toBe(900);
    expect(environment.CORS_ALLOWED_ORIGINS).toEqual([
      'http://localhost:5173',
      'http://127.0.0.1:5173',
    ]);
  });

  it('rejects a short JWT secret', () => {
    expect(() => loadEnvironment({ ...validSource, JWT_ACCESS_SECRET: 'short' })).toThrow(
      /JWT_ACCESS_SECRET/,
    );
  });

  it('rejects a missing database URL', () => {
    const { DATABASE_URL: _omitted, ...withoutDatabase } = validSource;
    expect(() => loadEnvironment(withoutDatabase)).toThrow(/DATABASE_URL/);
  });

  it('rejects a non-postgres database URL', () => {
    expect(() =>
      loadEnvironment({ ...validSource, DATABASE_URL: 'mysql://x@localhost/db' }),
    ).toThrow(/DATABASE_URL/);
  });

  const production = {
    ...validSource,
    NODE_ENV: 'production',
    CORS_ALLOWED_ORIGINS: 'https://hr.example.com',
    SMTP_URL: 'smtps://mail.example.com:465',
    MAIL_FROM: 'HRFlow <hr@example.com>',
    WEB_APP_URL: 'https://hr.example.com',
  };

  it('needs the mail server, sender and web address in production', () => {
    const { SMTP_URL: _smtp, MAIL_FROM: _from, WEB_APP_URL: _web, ...withoutMail } = production;
    expect(() => loadEnvironment(withoutMail)).toThrow(/SMTP_URL[^]*MAIL_FROM[^]*WEB_APP_URL/);
    expect(loadEnvironment(production).WEB_APP_URL).toBe(production.WEB_APP_URL);
  });

  it('refuses the sample secret and plain http addresses in production', () => {
    const sample = 'CHANGE_ME_access_secret_at_least_32_characters_long';
    expect(() => loadEnvironment({ ...production, JWT_ACCESS_SECRET: sample })).toThrow(/sample/);
    const http = 'http://hr.example.com';
    expect(() => loadEnvironment({ ...production, WEB_APP_URL: http })).toThrow(/WEB_APP_URL/);
    expect(() => loadEnvironment({ ...production, CORS_ALLOWED_ORIGINS: http })).toThrow(/CORS/);
    const local = 'http://localhost:8080';
    expect(loadEnvironment({ ...production, WEB_APP_URL: local }).WEB_APP_URL).toBe(local);
  });

  it('never echoes secret values in the error message', () => {
    const leakedSecret = 'tooshort-secret';
    let message = '';
    try {
      loadEnvironment({ ...validSource, JWT_ACCESS_SECRET: leakedSecret });
    } catch (error) {
      message = String(error);
    }
    expect(message).toContain('JWT_ACCESS_SECRET');
    expect(message).not.toContain(leakedSecret);
  });
});
