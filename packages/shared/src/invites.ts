// Accepting an invite: the e-mailed link carries a random token, which shows whose invite it is and lets that
// person ask for a code. A newer invite replaces the token, so an older link stops working.
import { z } from 'zod';
import { localeSchema } from './locale.js';

/** 32 random bytes in base64url: 43 characters. */
export const inviteTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

export const inviteLookupSchema = z.object({ token: inviteTokenSchema });
export type InviteLookup = z.infer<typeof inviteLookupSchema>;

export const inviteDetailsSchema = z.object({
  email: z.string(),
  expiresAt: z.iso.datetime(),
});
export type InviteDetails = z.infer<typeof inviteDetailsSchema>;

export const inviteCodeRequestSchema = z.object({
  token: inviteTokenSchema,
  locale: localeSchema.optional(),
});
export type InviteCodeRequest = z.infer<typeof inviteCodeRequestSchema>;
