// Guarding an account against somebody who knows its password: a fresh code from the account's own mailbox before
// any sensitive change, readable device names, and the "This wasn't me" link of the new-sign-in e-mail.
import { z } from 'zod';
import { otpCheckSchema } from './otp.js';
import { PASSWORD_MAX_LENGTH } from './auth.js';
import { localeSchema } from './locale.js';

/** Changes that need the current password and a code sent to the account's own address. */
export const STEP_UP_ACTIONS = [
  'sign_out_others',
  'sign_out_device',
  'change_password',
  'change_email',
  'transfer_ownership',
] as const;
export const stepUpActionSchema = z.enum(STEP_UP_ACTIONS);
export type StepUpAction = z.infer<typeof stepUpActionSchema>;

export const currentPasswordSchema = z.string().min(1).max(PASSWORD_MAX_LENGTH);

/** Asks for the code: answered with a challenge, and the code goes to the account's current address. */
export const stepUpRequestSchema = z.object({
  action: stepUpActionSchema,
  currentPassword: currentPasswordSchema,
  locale: localeSchema.optional(),
});
export type StepUpRequest = z.infer<typeof stepUpRequestSchema>;

/** The code that came back, sent along with the change it was asked for. Works once, for that change only. */
export const stepUpProofSchema = otpCheckSchema;
export type StepUpProof = z.infer<typeof stepUpProofSchema>;

export const sessionSignOutSchema = z.object({ stepUp: stepUpProofSchema });
export type SessionSignOutInput = z.infer<typeof sessionSignOutSchema>;

/** The owner makes another active Company Admin the owner; the id is in the path. */
export const ownershipTransferSchema = z.object({ stepUp: stepUpProofSchema });
export type OwnershipTransferInput = z.infer<typeof ownershipTransferSchema>;

/** The token of the "This wasn't me" link: 32 random bytes, base64url. */
export const signInAlertSchema = z.object({
  token: z
    .string()
    .min(20)
    .max(128)
    .regex(/^[A-Za-z0-9_-]+$/),
});
export type SignInAlertInput = z.infer<typeof signInAlertSchema>;

/** A device as people know it; parsed on the server from what the browser says about itself. */
export const deviceSchema = z.object({
  browser: z.string().nullable(),
  system: z.string().nullable(),
  phone: z.boolean(),
});
export type Device = z.infer<typeof deviceSchema>;

// Order matters: Edge, Opera and Samsung Internet also say "Chrome", and Chrome also says "Safari".
const BROWSERS: readonly (readonly [RegExp, string])[] = [
  [/Edg(e|A|iOS)?\//, 'Edge'],
  [/OPR\/|OPiOS\//, 'Opera'],
  [/SamsungBrowser\//, 'Samsung Internet'],
  [/YaBrowser\//, 'Yandex'],
  [/Firefox\/|FxiOS\//, 'Firefox'],
  [/Chrome\/|CriOS\//, 'Chrome'],
  [/Version\/[\d.]+.*Safari\//, 'Safari'],
];
const SYSTEMS: readonly (readonly [RegExp, string])[] = [
  [/iPhone/, 'iPhone'],
  [/iPad/, 'iPad'],
  [/Android/, 'Android'],
  [/Windows/, 'Windows'],
  [/CrOS/, 'ChromeOS'],
  [/Mac OS X|Macintosh/, 'macOS'],
  [/Linux/, 'Linux'],
];

const firstMatch = (text: string, names: readonly (readonly [RegExp, string])[]) =>
  names.find(([pattern]) => pattern.test(text))?.[1] ?? null;

/** "Chrome" and "Windows" from a User-Agent; nulls for whatever is not recognised. */
export function describeDevice(userAgent: string | null | undefined): Device {
  const text = userAgent ?? '';
  return {
    browser: firstMatch(text, BROWSERS),
    system: firstMatch(text, SYSTEMS),
    phone: /iPhone|iPad|Android|Mobile/.test(text),
  };
}
