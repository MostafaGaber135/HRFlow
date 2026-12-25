import { describe, expect, it } from 'vitest';
import { commandsFor } from './vercel-build.js';

const DATABASE_URL_UNPOOLED = 'postgresql://demo@localhost/demo';

describe('the build on Vercel', () => {
  it('changes the database only in Production, and only with "migrate deploy"', () => {
    expect(commandsFor({ VERCEL_ENV: 'production', DATABASE_URL_UNPOOLED })).toEqual([
      'pnpm run build',
      'pnpm run db:deploy',
    ]);
    for (const VERCEL_ENV of ['preview', 'development', undefined])
      expect(commandsFor({ VERCEL_ENV, DATABASE_URL_UNPOOLED })).toEqual(['pnpm run build']);
  });

  it('stops before building when Production has no direct address', () => {
    expect(() =>
      commandsFor({ VERCEL_ENV: 'production', DATABASE_URL: 'postgresql://pooled' }),
    ).toThrow(/DATABASE_URL_UNPOOLED is missing/);
  });
});
