// Validation for sign-up, sign-in and the session the API returns, shared by the web forms and the API.
// The API parses every request body with these schemas; the web reuses them in React Hook Form.
import { z } from 'zod';
import { localeSchema } from './locale.js';
import { otpChallengeSchema } from './otp.js';
import { bilingualSchema } from './common-schemas.js';
import { permissionKeySchema } from './permissions.js';
import { unmetPasswordRules } from './password-rules.js';

/** Upper bound keeps hashing cost bounded (argon2 work grows with input). */
export const PASSWORD_MAX_LENGTH = 128;
const EMAIL_MAX_LENGTH = 254;
const NAME_MIN_LENGTH = 2;
const NAME_MAX_LENGTH = 120;

export const TEAM_SIZES = ['1-10', '11-50', '51-200', '201+'] as const;
export const teamSizeSchema = z.enum(TEAM_SIZES);
export type TeamSize = z.infer<typeof teamSizeSchema>;

export const emailSchema = z.string().trim().toLowerCase().max(EMAIL_MAX_LENGTH).pipe(z.email());

export const newPasswordSchema = z
  .string()
  .max(PASSWORD_MAX_LENGTH)
  .refine((value) => unmetPasswordRules(value).length === 0, { error: 'too_weak' });

const personOrCompanyName = z.string().trim().min(NAME_MIN_LENGTH).max(NAME_MAX_LENGTH);

export const signUpSchema = z.object({
  companyName: personOrCompanyName,
  fullName: personOrCompanyName,
  email: emailSchema,
  password: newPasswordSchema,
  teamSize: teamSizeSchema,
  acceptTerms: z.literal(true),
  locale: localeSchema,
});
export type SignUpInput = z.infer<typeof signUpSchema>;

export const signInSchema = z.object({
  email: emailSchema,
  /** No policy check on sign-in: an old password must still be able to fail with the generic error. */
  password: z.string().min(1).max(PASSWORD_MAX_LENGTH),
  remember: z.boolean(),
  /** The language on screen; kept as the person's own when they have not saved one yet. */
  locale: localeSchema.optional(),
});
export type SignInInput = z.infer<typeof signInSchema>;

export const forgotPasswordSchema = z.object({
  email: emailSchema,
  locale: localeSchema.optional(),
});
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

/** Answer to a correct code: a short-lived, one-time pass for choosing the new password. */
export const passwordPassSchema = z.object({ token: z.string() });
export type PasswordPass = z.infer<typeof passwordPassSchema>;

const LINK_TOKEN_MAX_LENGTH = 128;
export const passwordResetSchema = z.object({
  token: z.string().min(1).max(LINK_TOKEN_MAX_LENGTH),
  password: newPasswordSchema,
  locale: localeSchema.optional(),
});
export type PasswordResetInput = z.infer<typeof passwordResetSchema>;

export const sessionUserSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  name: bilingualSchema,
  role: z.object({ key: z.string(), name: bilingualSchema }),
  permissions: z.array(permissionKeySchema),
  company: z.object({ id: z.uuid(), name: bilingualSchema }),
  /** The saved language; null until one is known. */
  locale: localeSchema.nullable(),
  /** A visitor of the public demo: the account is shared, and almost nothing can be changed (docs/DEMO.md). */
  demo: z.literal(true).optional(),
});
export type SessionUser = z.infer<typeof sessionUserSchema>;

export const sessionSchema = z.object({
  accessToken: z.string(),
  /** Seconds until the access token expires; the web refreshes shortly before. */
  expiresIn: z.number().int().positive(),
  user: sessionUserSchema,
});
export type Session = z.infer<typeof sessionSchema>;

/** The public demo's one-click sign-in: whose view of the sample company to open. */
export const DEMO_ROLES = ['owner', 'manager', 'employee'] as const;
export const demoSignInSchema = z.object({ role: z.enum(DEMO_ROLES) });
export type DemoSignInInput = z.infer<typeof demoSignInSchema>;
export type DemoRole = DemoSignInInput['role'];
/** Only a server that is the demo sends more than `enabled`. */
export const demoStatusSchema = z.object({
  enabled: z.boolean(),
  /** The sample company exists, so the one-click sign-in works. */
  ready: z.boolean().optional(),
  /** False: this server sends no e-mail, so sign-up and "Forgot password?" are closed. */
  accountMail: z.boolean().optional(),
});
export type DemoStatus = z.infer<typeof demoStatusSchema>;

/** A right password for an address that was never confirmed starts the code step instead of a session. */
export const signInResultSchema = z.union([
  sessionSchema,
  z.object({ verification: otpChallengeSchema }),
]);
export type SignInResult = z.infer<typeof signInResultSchema>;

/** Names of the cookies and header used by the refresh flow (see the API's auth module). */
export const AUTH_COOKIE_NAMES = {
  refreshToken: 'hrflow_rt',
  csrfToken: 'hrflow_csrf',
  /** A random id per browser, so a sign-in from a browser never seen before can be told about. */
  device: 'hrflow_device',
} as const;
export const CSRF_HEADER_NAME = 'x-csrf-token';
