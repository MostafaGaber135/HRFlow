// Brute-force limits for the auth endpoints and the keys they count under. Emails are hashed before they
// become Redis keys, so no address is stored in Redis.
import type { StepUpAction } from '@hrflow/shared';
import type { RateRule } from '../security/rate-limiter.js';
import { digestOf } from './token-hash.js';

const MINUTE = 60;
const HOUR = 60 * MINUTE;

export const AUTH_RATE_RULES = {
  /** Any sign-in attempt from one address. A whole office shares one address and signs in at nine o'clock. */
  signInPerIp: { limit: 300, windowSeconds: 15 * MINUTE },
  /** Wrong passwords from one address, over any number of accounts. */
  signInFailuresPerIp: { limit: 50, windowSeconds: 15 * MINUTE },
  /** Failed passwords for one email (existing or not): the 5th failure locks it for 15 minutes. */
  signInFailuresPerEmail: { limit: 5, windowSeconds: 15 * MINUTE },
  signUpPerIp: { limit: 5, windowSeconds: HOUR },
  refreshPerIp: { limit: 600, windowSeconds: MINUTE },
  passwordResetPerIp: { limit: 20, windowSeconds: 15 * MINUTE },
  /** Wrong passwords and wrong codes for one sensitive change; right answers are not counted. */
  stepUpFailuresPerAction: { limit: 5, windowSeconds: 15 * MINUTE },
  avatarUploadsPerUser: { limit: 20, windowSeconds: HOUR },
  /** Reset messages an admin sends to one employee. */
  adminLinksPerUser: { limit: 5, windowSeconds: HOUR },
  /** People an admin adds, re-invites or gives another address: slows down guessing who has an account. */
  invitesPerAdmin: { limit: 20, windowSeconds: HOUR },
  invitesPerIp: { limit: 20, windowSeconds: HOUR },
  /** "A company tried to add you" notices to one person, however many companies try. */
  addAttemptNoticesPerUser: { limit: 3, windowSeconds: 24 * HOUR },
  /** Invite links opened from one address: a token is 32 random bytes, so this only slows down noise. */
  inviteLookupsPerIp: { limit: 30, windowSeconds: 15 * MINUTE },
  /** "This wasn't me" links opened from one address: 32 random bytes each, so this only slows down noise. */
  signInAlertsPerIp: { limit: 30, windowSeconds: 15 * MINUTE },
  /** "Did the code e-mail go out?" The code screen asks every 2 seconds for a minute; an office shares one IP. */
  codeMailChecksPerIp: { limit: 300, windowSeconds: 15 * MINUTE },
} as const satisfies Record<string, RateRule>;

export const throttleKeys = {
  signInIp: (ip: string) => `sign-in:ip:${ip}`,
  signInFailuresIp: (ip: string) => `sign-in:failures:ip:${ip}`,
  signInEmail: (email: string) => `sign-in:email:${digestOf(email)}`,
  signUpIp: (ip: string) => `sign-up:ip:${ip}`,
  refreshIp: (ip: string) => `refresh:ip:${ip}`,
  resetIp: (ip: string) => `password-reset:ip:${ip}`,
  stepUpFailures: (userId: string, action: StepUpAction) => `step-up:failures:${action}:${userId}`,
  avatarUpload: (userId: string) => `avatar:user:${userId}`,
  adminLink: (userId: string) => `admin-link:user:${userId}`,
  invitesByAdmin: (userId: string) => `invites:admin:${userId}`,
  invitesByIp: (ip: string) => `invites:ip:${ip}`,
  addAttemptNotice: (userId: string) => `add-attempt:user:${userId}`,
  inviteIp: (ip: string) => `invite:ip:${ip}`,
  codeMailIp: (ip: string) => `code-mail:ip:${ip}`,
  signInAlertIp: (ip: string) => `sign-in-alert:ip:${ip}`,
};
