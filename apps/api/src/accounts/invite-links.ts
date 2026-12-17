// Invite links: a random token in the e-mail, only its SHA-256 in the database, and an expiry. Sending a new
// invite clears the old token and every open code, so an older link or code stops working at once.
import { digestOf, newOpaqueToken } from '../auth/token-hash.js';
import type { TenantTransaction } from '../tenancy/tenant-prisma.service.js';

const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;

export function inviteExpiry(days: number, now = new Date()): Date {
  return new Date(now.getTime() + days * DAY_MILLISECONDS);
}

/** The token for the e-mail and the digest to store; the token itself is never stored. */
export function newInviteToken(): { token: string; tokenHash: string } {
  const token = newOpaqueToken();
  return { token, tokenHash: digestOf(token) };
}

/** Where an invited person may still accept: this token's, not expired, still invited and active. */
export function openInvite(token: string, now = new Date()) {
  return {
    inviteTokenHash: digestOf(token),
    inviteExpiresAt: { gt: now },
    awaitingPassword: true,
    status: 'active' as const,
  };
}

/** Ends the current invite (its link, codes and passes) and gives the person a fresh expiry. */
export async function restartInvite(
  tx: TenantTransaction,
  userId: string,
  expiresAt: Date,
): Promise<void> {
  await tx.user.update({
    where: { id: userId },
    data: { inviteTokenHash: null, inviteExpiresAt: expiresAt },
  });
  await tx.otpChallenge.updateMany({
    where: { userId, consumedAt: null },
    data: { consumedAt: new Date() },
  });
  await tx.passwordToken.deleteMany({ where: { userId, usedAt: null } });
}
