// Contracts of the profile page: what people may change about themselves, and what only an admin changes.
import { z } from 'zod';
import { currentPasswordSchema, deviceSchema, stepUpProofSchema } from './account-security.js';
import { emailSchema, newPasswordSchema } from './auth.js';
import { bilingualSchema } from './common-schemas.js';
import { EMPLOYEE_NAME_MAX_LENGTH } from './employees.js';
import { phoneSchema } from './phone.js';
import { localeSchema } from './locale.js';
import { notificationPreferencesSchema } from './notification-preferences.js';
import { isoDateSchema } from './working-days.js';

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const AVATAR_FIELD = 'avatar';
export const AVATAR_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
/** The stored picture is a square of this many pixels. */
export const AVATAR_SIZE = 256;

export const profileSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  name: bilingualSchema,
  phone: z.string().nullable(),
  locale: localeSchema.nullable(),
  hasAvatar: z.boolean(),
  notifications: notificationPreferencesSchema,
  /** Read only: managed by the company admin. */
  employment: z.object({
    employeeNumber: z.string(),
    jobTitle: z.string().nullable(),
    role: bilingualSchema,
    department: bilingualSchema.nullable(),
    manager: bilingualSchema.nullable(),
    joinedOn: isoDateSchema,
  }),
});
export type Profile = z.infer<typeof profileSchema>;

export const profileInputSchema = z.object({
  nameAr: z.string().trim().min(1).max(EMPLOYEE_NAME_MAX_LENGTH),
  /** Required here, unlike in the admin's form: an emptied name would silently come back as the Arabic one. */
  nameEn: z.string().trim().min(1).max(EMPLOYEE_NAME_MAX_LENGTH),
  phone: phoneSchema,
});
export type ProfileInput = z.infer<typeof profileInputSchema>;

export const preferencesInputSchema = z.object({
  locale: localeSchema.optional(),
  notifications: notificationPreferencesSchema.optional(),
});
export type PreferencesInput = z.infer<typeof preferencesInputSchema>;

const currentPassword = currentPasswordSchema;

/** Needs the current password and a code from the account's own mailbox (stepUp, action change_password). */
export const passwordChangeSchema = z.object({
  currentPassword,
  newPassword: newPasswordSchema,
  stepUp: stepUpProofSchema,
});
export type PasswordChangeInput = z.infer<typeof passwordChangeSchema>;

/** Needs the current password and a code from the current mailbox (action change_email); then one from the new. */
export const emailChangeSchema = z.object({
  email: emailSchema,
  currentPassword,
  locale: localeSchema.optional(),
  stepUp: stepUpProofSchema,
});
export type EmailChangeInput = z.infer<typeof emailChangeSchema>;

export const activeSessionSchema = z.object({
  id: z.uuid(),
  /** Browser and system as far as they are known; the raw description never leaves the server. */
  device: deviceSchema,
  current: z.boolean(),
  /** The first sign-in of this session. */
  startedAt: z.iso.datetime(),
  lastUsedAt: z.iso.datetime(),
});
export type ActiveSession = z.infer<typeof activeSessionSchema>;
export const activeSessionListSchema = z.object({ items: z.array(activeSessionSchema) });
export type ActiveSessionList = z.infer<typeof activeSessionListSchema>;

/** Who in the company has a picture, and its current version; the picture itself is fetched per person. */
export const avatarIndexSchema = z.object({ versions: z.record(z.string(), z.string()) });
export type AvatarIndex = z.infer<typeof avatarIndexSchema>;
