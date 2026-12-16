// Brute-force limits for the auth endpoints and the keys they count under. Emails are hashed before they
// become Redis keys, so no address is stored in Redis.
import type { RateRule } from '../security/rate-limiter.js';
import { digestOf } from './token-hash.js';

const MINUTE = 60;
const HOUR = 60 * MINUTE;

export const AUTH_RATE_RULES = {
  /** Any sign-in attempt from one address. */
  signInPerIp: { limit: 20, windowSeconds: 15 * MINUTE },
  /** Failed passwords for one email (existing or not): the 5th failure locks it for 15 minutes. */
  signInFailuresPerEmail: { limit: 5, windowSeconds: 15 * MINUTE },
  signUpPerIp: { limit: 5, windowSeconds: HOUR },
  refreshPerIp: { limit: 60, windowSeconds: MINUTE },
  forgotPasswordPerIp: { limit: 10, windowSeconds: HOUR },
  /** More requests for one address get the same answer but send nothing. */
  forgotPasswordPerEmail: { limit: 3, windowSeconds: HOUR },
  passwordResetPerIp: { limit: 20, windowSeconds: 15 * MINUTE },
  /** Links an admin sends to one employee. */
  adminLinksPerUser: { limit: 5, windowSeconds: HOUR },
} as const satisfies Record<string, RateRule>;

export const throttleKeys = {
  signInIp: (ip: string) => `sign-in:ip:${ip}`,
  signInEmail: (email: string) => `sign-in:email:${digestOf(email)}`,
  signUpIp: (ip: string) => `sign-up:ip:${ip}`,
  refreshIp: (ip: string) => `refresh:ip:${ip}`,
  forgotIp: (ip: string) => `forgot:ip:${ip}`,
  forgotEmail: (email: string) => `forgot:email:${digestOf(email)}`,
  resetIp: (ip: string) => `password-reset:ip:${ip}`,
  adminLink: (userId: string) => `admin-link:user:${userId}`,
};
