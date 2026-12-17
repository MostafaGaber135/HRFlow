import { describe, expect, it } from 'vitest';
import { inviteTokenSchema } from './invites.js';

describe('inviteTokenSchema', () => {
  it('takes a 43-character base64url token', () => {
    expect(inviteTokenSchema.safeParse('a'.repeat(42) + '_').success).toBe(true);
  });

  it('refuses other lengths, spaces and addresses', () => {
    for (const token of [
      '',
      'a'.repeat(42),
      'a'.repeat(44),
      `${'a'.repeat(42)} `,
      'name@example.com',
    ])
      expect(inviteTokenSchema.safeParse(token).success).toBe(false);
  });
});
