// Validation for sign-up, sign-in and the session the API returns, shared by the web forms and the API.
// The API parses every request body with these schemas; the web reuses them in React Hook Form.
import { z } from 'zod';
import { bilingualSchema } from './common-schemas.js';
import { permissionKeySchema } from './permissions.js';

/** "8 أحرف على الأقل / At least 8 characters" in the sign-up design. */
export const PASSWORD_MIN_LENGTH = 8;
/** Upper bound keeps hashing cost bounded (argon2 work grows with input). */
export const PASSWORD_MAX_LENGTH = 128;
const EMAIL_MAX_LENGTH = 254;
const NAME_MIN_LENGTH = 2;
const NAME_MAX_LENGTH = 120;

export const TEAM_SIZES = ['1-10', '11-50', '51-200', '201+'] as const;
export const teamSizeSchema = z.enum(TEAM_SIZES);
export type TeamSize = z.infer<typeof teamSizeSchema>;

export const LOCALES = ['ar', 'en'] as const;
export const localeSchema = z.enum(LOCALES);
export type Locale = z.infer<typeof localeSchema>;

export const emailSchema = z.string().trim().toLowerCase().max(EMAIL_MAX_LENGTH).pipe(z.email());

export const newPasswordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH)
  .max(PASSWORD_MAX_LENGTH)
  .refine((value) => value.trim().length >= PASSWORD_MIN_LENGTH, { error: 'too_weak' });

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
});
export type SignInInput = z.infer<typeof signInSchema>;

export const forgotPasswordSchema = z.object({ email: emailSchema });
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

const LINK_TOKEN_MAX_LENGTH = 128;
export const passwordResetSchema = z.object({
  token: z.string().min(1).max(LINK_TOKEN_MAX_LENGTH),
  password: newPasswordSchema,
});
export type PasswordResetInput = z.infer<typeof passwordResetSchema>;

export const sessionUserSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  name: bilingualSchema,
  role: z.object({ key: z.string(), name: bilingualSchema }),
  permissions: z.array(permissionKeySchema),
  company: z.object({ id: z.uuid(), name: bilingualSchema }),
});
export type SessionUser = z.infer<typeof sessionUserSchema>;

export const sessionSchema = z.object({
  accessToken: z.string(),
  /** Seconds until the access token expires; the web refreshes shortly before. */
  expiresIn: z.number().int().positive(),
  user: sessionUserSchema,
});
export type Session = z.infer<typeof sessionSchema>;

/** Names of the cookies and header used by the refresh flow (see the API's auth module). */
export const AUTH_COOKIE_NAMES = { refreshToken: 'hrflow_rt', csrfToken: 'hrflow_csrf' } as const;
export const CSRF_HEADER_NAME = 'x-csrf-token';
