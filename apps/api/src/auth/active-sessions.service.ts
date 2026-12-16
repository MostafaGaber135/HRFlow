// The devices a person is signed in on. One sign-in is one family of refresh tokens; the family of the caller's own
// cookie is "this device". Signing the others out also ends their access tokens at once.
import { Injectable } from '@nestjs/common';
import type { ActiveSessionList } from '@hrflow/shared';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../database/prisma.service.js';
import type { SessionOwner } from './refresh-token.service.js';
import { SessionService, type StartedSession } from './session.service.js';
import { digestOf } from './token-hash.js';

@Injectable()
export class ActiveSessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
  ) {}

  async list(owner: SessionOwner, token: string): Promise<ActiveSessionList> {
    const current = await this.own(owner, token);
    // The newest unused token of each family; the others of it are already spent.
    const live = await this.prisma.refreshToken.findMany({
      where: { ...owner, revokedAt: null, usedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      distinct: ['familyId'],
    });
    const starts = await this.prisma.refreshToken.groupBy({
      by: ['familyId'],
      where: { companyId: owner.companyId, familyId: { in: live.map((row) => row.familyId) } },
      _min: { createdAt: true },
    });
    const startOf = new Map(starts.map((row) => [row.familyId, row._min.createdAt]));
    const items = live.map((row) => ({
      id: row.familyId,
      device: row.userAgent,
      current: row.familyId === current.familyId,
      startedAt: (startOf.get(row.familyId) ?? row.createdAt).toISOString(),
      lastUsedAt: row.createdAt.toISOString(),
    }));
    return { items: items.sort((first, second) => Number(second.current) - Number(first.current)) };
  }

  async signOutOthers(
    owner: SessionOwner,
    token: string,
    device: string | null,
  ): Promise<StartedSession> {
    const { persistent } = await this.own(owner, token);
    const { userId, companyId } = owner;
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId, companyId },
        data: { passwordChangedAt: new Date() },
      }),
      this.prisma.auditLog.create({
        data: {
          ...{ companyId, actorId: userId, entityId: userId },
          action: 'session.others_signed_out',
          entityType: 'account',
        },
      }),
    ]);
    return this.startAgain(owner, { persistent, device });
  }

  /** Is this cookie's sign-in a "remember me" one? Throws when it is not the caller's. */
  async isPersistent(owner: SessionOwner, token: string): Promise<boolean> {
    return (await this.own(owner, token)).persistent;
  }

  /** Revokes every refresh token and gives the calling device a new session, so it stays signed in. */
  async startAgain(
    owner: SessionOwner,
    options: { persistent: boolean; device: string | null },
  ): Promise<StartedSession> {
    await this.prisma.refreshToken.updateMany({
      where: { ...owner, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return this.sessions.start(owner, options);
  }

  private async own(owner: SessionOwner, token: string) {
    const stored = await this.prisma.refreshToken.findFirst({
      where: { ...owner, tokenHash: digestOf(token), revokedAt: null },
    });
    if (!stored) throw new ApiException('SESSION_EXPIRED');
    return stored;
  }
}
