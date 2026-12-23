// Refresh-token rotation with reuse detection. Each use marks the token used and issues the next one in the
// same family; presenting a used token later means it was stolen, so the whole family is revoked.
import { Inject, Injectable } from '@nestjs/common';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../database/prisma.service.js';
import { DemoPolicy } from '../demo/demo-policy.js';
import { digestOf, newOpaqueToken } from './token-hash.js';

const MILLISECONDS_PER_HOUR = 60 * 60 * 1000;
const HOURS_PER_DAY = 24;
/**
 * A page reloaded while its refresh is under way never receives the new token and sends the old one again a moment
 * later. That short repeat gets another token; any later one is treated as theft.
 */
export const REPEAT_GRACE_SECONDS = 10;
const MILLISECONDS_PER_SECOND = 1000;
/** Without "remember me" a sign-in lasts one working day at most. */
export const SESSION_ONLY_TTL_HOURS = 12;

export interface SessionOwner {
  userId: string;
  companyId: string;
}

export interface SessionOptions {
  /** "Remember me". */
  persistent: boolean;
  /** The browser's description of itself, for the list of active sessions. */
  device: string | null;
}

export interface IssuedRefreshToken extends SessionOwner {
  token: string;
  /** One sign-in: every token rotated from it shares this id. */
  familyId: string;
  persistent: boolean;
  expiresAt: Date;
}

@Injectable()
export class RefreshTokenService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(ENVIRONMENT) private readonly environment: Environment,
    private readonly demo: DemoPolicy,
  ) {}

  private lifetimeHours(persistent: boolean): number {
    return persistent
      ? this.environment.REFRESH_TOKEN_TTL_DAYS * HOURS_PER_DAY
      : SESSION_ONLY_TTL_HOURS;
  }

  async issue(
    owner: SessionOwner,
    { persistent, device }: SessionOptions,
    familyId: string = crypto.randomUUID(),
  ): Promise<IssuedRefreshToken> {
    const token = newOpaqueToken();
    const expiresAt = new Date(Date.now() + this.lifetimeHours(persistent) * MILLISECONDS_PER_HOUR);
    await this.prisma.refreshToken.create({
      data: {
        ...{ ...owner, familyId, persistent, expiresAt },
        userAgent: device,
        tokenHash: digestOf(token),
      },
    });
    return { ...owner, token, familyId, persistent, expiresAt };
  }

  /** Exchanges a valid token for a new one; any problem ends the session with SESSION_EXPIRED. */
  async rotate(token: string): Promise<IssuedRefreshToken> {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: digestOf(token) },
    });
    if (!stored || stored.revokedAt || stored.expiresAt <= new Date())
      throw new ApiException('SESSION_EXPIRED');
    if (this.demo.isLeftOver(stored.userAgent)) throw new ApiException('SESSION_EXPIRED');
    const claimed = await this.prisma.refreshToken.updateMany({
      where: { id: stored.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (claimed.count === 0 && !(await this.isImmediateRepeat(stored.id))) {
      await this.revokeFamily(stored.familyId, stored.companyId, 'session.reuse_detected');
      throw new ApiException('SESSION_EXPIRED');
    }
    return this.issue(
      { userId: stored.userId, companyId: stored.companyId },
      { persistent: stored.persistent, device: stored.userAgent },
      stored.familyId,
    );
  }

  /** Read again, because the first use or a sign-out may have happened after the token was looked up. */
  private async isImmediateRepeat(id: string): Promise<boolean> {
    const repeats = await this.prisma.refreshToken.count({
      where: {
        id,
        revokedAt: null,
        usedAt: { gte: new Date(Date.now() - REPEAT_GRACE_SECONDS * MILLISECONDS_PER_SECOND) },
      },
    });
    return repeats > 0;
  }

  /** Sign-out: revokes the presented token's family. Unknown tokens are ignored (sign-out always succeeds). */
  async revokeByToken(token: string): Promise<void> {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: digestOf(token) },
    });
    if (stored)
      await this.revokeFamily(
        stored.familyId,
        stored.companyId,
        'session.signed_out',
        stored.userId,
      );
  }

  private async revokeFamily(
    familyId: string,
    companyId: string,
    action: string,
    actorId?: string,
  ): Promise<void> {
    const ended = { where: { familyId, revokedAt: null }, data: { revokedAt: new Date() } };
    // Visitors of the demo can read its activity log: one visitor's coming and going is not for the others.
    if (await this.demo.isDemoCompany(companyId)) {
      await this.prisma.refreshToken.updateMany(ended);
      return;
    }
    await this.prisma.$transaction([
      this.prisma.refreshToken.updateMany(ended),
      this.prisma.auditLog.create({
        data: { companyId, actorId, action, entityType: 'session', entityId: familyId },
      }),
    ]);
  }
}
