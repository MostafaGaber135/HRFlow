// Browsers a person signed in from, and the "New sign-in to your account" e-mail every new session sends, from a known
// browser too, whose "This wasn't me" link (single-use) ends every session and locks the password until a reset by code.
import { Injectable } from '@nestjs/common';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../database/prisma.service.js';
import { MailQueue } from '../mail/mail.queue.js';
import { OtpService } from '../otp/otp.service.js';
import { DemoPolicy } from '../demo/demo-policy.js';
import type { SessionOwner } from './refresh-token.service.js';
import { digestOf, newOpaqueToken } from './token-hash.js';

const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;
/** How long the "This wasn't me" link works. */
export const SIGN_IN_ALERT_LIFETIME_DAYS = 7;
/** A device id is 32 random bytes in base64url; anything else in the cookie is replaced. */
const DEVICE_TOKEN = /^[A-Za-z0-9_-]{43}$/;

export interface SeenDevice {
  /** For the device cookie: the same id again, or a new one. */
  token: string;
}

export interface Arrival {
  /** The id in the browser's device cookie, if any. */
  deviceToken: string | undefined;
  userAgent: string | null;
  /** The session that came with creating the account: the welcome e-mail announces that one. */
  accountCreated?: boolean;
}

@Injectable()
export class KnownDevicesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mails: MailQueue,
    private readonly otp: OtpService,
    private readonly demo: DemoPolicy,
  ) {}

  /** Remembers this browser for the person and tells them about the new session. */
  async arrive(owner: SessionOwner, arrival: Arrival): Promise<SeenDevice> {
    const known = arrival.deviceToken && DEVICE_TOKEN.test(arrival.deviceToken);
    const token = known && arrival.deviceToken ? arrival.deviceToken : newOpaqueToken();
    const deviceHash = digestOf(token);
    const { userId, companyId } = owner;
    const device = await this.prisma.knownDevice.upsert({
      where: { userId_deviceHash: { userId, deviceHash } },
      update: { lastSeenAt: new Date(), userAgent: arrival.userAgent },
      create: { companyId, userId, deviceHash, userAgent: arrival.userAgent },
      select: { id: true },
    });
    if (!arrival.accountCreated) await this.warn(owner, device.id);
    return { token };
  }

  private async warn(owner: SessionOwner, deviceId: string): Promise<void> {
    const alert = await this.prisma.signInAlert.create({
      data: {
        ...owner,
        deviceId,
        expiresAt: new Date(Date.now() + SIGN_IN_ALERT_LIFETIME_DAYS * DAY_MILLISECONDS),
      },
      select: { id: true },
    });
    await this.mails.addQuietly([
      { kind: 'account', type: 'newSignIn', userId: owner.userId, alertId: alert.id },
    ]);
  }

  /**
   * "This wasn't me": works once. Ends every session at once, spends every open code and reset pass, and the
   * password stops opening the account until a new one is chosen with a code from the e-mail.
   */
  async disown(token: string): Promise<void> {
    const now = new Date();
    const alert = await this.prisma.signInAlert.findFirst({
      where: {
        tokenHash: digestOf(token),
        usedAt: null,
        expiresAt: { gt: now },
        user: { status: 'active' },
      },
      select: {
        ...{ id: true, userId: true, companyId: true, deviceId: true },
        user: { select: { email: true } },
      },
    });
    // It would sign every visitor of a demo account out.
    if (!alert || this.demo.isDemoAccount(alert.user.email)) throw new ApiException('LINK_INVALID');
    await this.lockOut(alert, now);
    await this.otp.cancelOpen(alert.userId, now);
  }

  private async lockOut(
    {
      id,
      userId,
      companyId,
      deviceId,
    }: { id: string; userId: string; companyId: string; deviceId: string },
    now: Date,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.signInAlert.updateMany({
        where: { id, usedAt: null },
        data: { usedAt: now },
      });
      if (claimed.count === 0) throw new ApiException('LINK_INVALID');
      await tx.user.update({
        where: { id: userId },
        data: { passwordResetRequired: true, passwordChangedAt: now },
      });
      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.passwordToken.deleteMany({ where: { userId, usedAt: null } });
      // The browser that was disowned is no longer trusted: signing in from it warns again.
      await tx.knownDevice.updateMany({
        where: { id: deviceId },
        data: { deviceHash: digestOf(newOpaqueToken()) },
      });
      await tx.auditLog.create({
        data: {
          ...{ companyId, actorId: userId, entityId: userId },
          action: 'account.sign_in_disowned',
          entityType: 'account',
        },
      });
    });
  }
}
