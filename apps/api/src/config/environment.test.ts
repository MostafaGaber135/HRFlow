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
    MAIL_MODE: 'smtp',
    SMTP_URL: 'smtps://mail.example.com:465',
    MAIL_FROM_ADDRESS: 'hr@example.com',
    MAIL_FROM_NAME: 'HRFlow',
    WEB_APP_URL: 'https://hr.example.com',
  };

  it('sends to Mailpit unless real delivery is asked for', () => {
    const environment = loadEnvironment(validSource);
    expect(environment.MAIL_MODE).toBe('mailpit');
    expect(environment.MAILPIT_SMTP_URL).toBe('smtp://localhost:1025');
  });

  it('names every missing mail setting in smtp mode, without their values', () => {
    const secretUrl = 'smtps://user:smtp-password-1@mail.example.com:465';
    let message = '';
    try {
      loadEnvironment({ ...validSource, MAIL_MODE: 'smtp', SMTP_URL: secretUrl });
    } catch (error) {
      message = String(error);
    }
    expect(message).toMatch(/MAIL_FROM_ADDRESS[^]*MAIL_FROM_NAME/);
    // BUG-I2: a reply address is optional and never filled in for anybody.
    expect(message).not.toContain('MAIL_REPLY_TO');
    expect(message).not.toContain('SMTP_URL');
    expect(message).not.toContain('smtp-password-1');
    expect(() => loadEnvironment({ ...validSource, MAIL_MODE: 'smtp' })).toThrow(/SMTP_URL/);
  });

  it('needs real delivery and the web address in production', () => {
    const { WEB_APP_URL: _web, ...withoutWeb } = production;
    expect(() => loadEnvironment(withoutWeb)).toThrow(/WEB_APP_URL/);
    expect(() => loadEnvironment({ ...production, MAIL_MODE: 'mailpit' })).toThrow(/MAIL_MODE/);
    expect(loadEnvironment(production).WEB_APP_URL).toBe(production.WEB_APP_URL);
  });

  it('runs without e-mail only as the public demo, in production too', () => {
    const { SMTP_URL: _url, MAIL_FROM_ADDRESS: _from, MAIL_FROM_NAME: _name, ...rest } = production;
    const off = { ...rest, MAIL_MODE: 'off' };
    expect(loadEnvironment({ ...off, DEMO_MODE: 'true' }).MAIL_MODE).toBe('off');
    for (const source of [
      off,
      { ...off, DEMO_MODE: 'false' },
      { ...validSource, MAIL_MODE: 'off' },
    ])
      expect(() => loadEnvironment(source)).toThrow(/MAIL_MODE: off is only for the public demo/);
  });

  it('runs without Redis only as a demo without jobs and mail, which then needs the timer’s secret', () => {
    const { REDIS_URL: _redis, ...withoutRedis } = validSource;
    const demo = {
      ...withoutRedis,
      DEMO_MODE: 'true',
      JOBS_ENABLED: 'false',
      MAIL_MODE: 'off',
      CRON_SECRET: 'c'.repeat(32),
    };
    expect(loadEnvironment(demo).REDIS_URL).toBeUndefined();
    for (const source of [
      withoutRedis,
      { ...demo, DEMO_MODE: 'false', MAIL_MODE: 'mailpit' },
      { ...demo, JOBS_ENABLED: 'true' },
      { ...demo, MAIL_MODE: 'mailpit' },
    ])
      expect(() => loadEnvironment(source)).toThrow(/REDIS_URL: required/);
    const { CRON_SECRET: _secret, ...withoutSecret } = demo;
    expect(() => loadEnvironment(withoutSecret)).toThrow(/CRON_SECRET: required without Redis/);
    expect(() => loadEnvironment({ ...demo, CRON_SECRET: 'short' })).toThrow(/CRON_SECRET/);
  });

  it('starts on Vercel only in its Production environment', () => {
    expect(loadEnvironment({ ...validSource, VERCEL_ENV: 'production' }).VERCEL_ENV).toBe(
      'production',
    );
    for (const VERCEL_ENV of ['preview', 'development', ''])
      expect(() => loadEnvironment({ ...validSource, VERCEL_ENV })).toThrow(/only in Vercel's/);
  });

  it('refuses the password of the sample accounts in production, without repeating it', () => {
    const withSeed = { ...production, SEED_DEFAULT_PASSWORD: 'some-seed-password-9' };
    expect(() => loadEnvironment(withSeed)).toThrow(/SEED_DEFAULT_PASSWORD/);
    expect(() => loadEnvironment(withSeed)).not.toThrow(/some-seed-password-9/);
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

  it('takes an optional PNG logo, https in production, and never an SVG', () => {
    expect(loadEnvironment(validSource).MAIL_LOGO_URL).toBeUndefined();
    expect(loadEnvironment({ ...validSource, MAIL_LOGO_URL: '' }).MAIL_LOGO_URL).toBeUndefined();
    const png = 'https://cdn.example.com/hrflow.PNG';
    expect(loadEnvironment({ ...validSource, MAIL_LOGO_URL: png }).MAIL_LOGO_URL).toBe(png);
    const svg = 'https://cdn.example.com/hrflow.svg';
    expect(() => loadEnvironment({ ...validSource, MAIL_LOGO_URL: svg })).toThrow(/MAIL_LOGO_URL/);
    const http = 'http://cdn.example.com/hrflow.png';
    expect(() => loadEnvironment({ ...production, MAIL_LOGO_URL: http })).toThrow(
      /MAIL_LOGO_URL: must use https/,
    );
  });

  it('keeps the help address apart from the reply address, and both optional outside smtp', () => {
    const environment = loadEnvironment({
      ...validSource,
      MAIL_SUPPORT_ADDRESS: 'help@example.com',
    });
    expect(environment.MAIL_SUPPORT_ADDRESS).toBe('help@example.com');
    expect(environment.MAIL_REPLY_TO).toBeUndefined();
    expect(loadEnvironment(validSource).MAIL_SUPPORT_ADDRESS).toBeUndefined();
    expect(() => loadEnvironment({ ...validSource, MAIL_SUPPORT_ADDRESS: 'nope' })).toThrow(
      /MAIL_SUPPORT_ADDRESS/,
    );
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
