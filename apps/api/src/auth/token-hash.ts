// Random opaque tokens and their SHA-256 digests: only digests are stored, so a database leak yields no sessions.
// newOpaqueToken() for refresh and CSRF tokens; digestOf() before any lookup; sameSecret() for constant-time compare.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const TOKEN_BYTES = 32;

export function newOpaqueToken(): string {
  return randomBytes(TOKEN_BYTES).toString('base64url');
}

export function digestOf(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function sameSecret(first: string, second: string): boolean {
  const a = Buffer.from(digestOf(first));
  const b = Buffer.from(digestOf(second));
  return timingSafeEqual(a, b);
}
