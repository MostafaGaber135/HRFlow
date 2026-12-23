// The devices a person is signed in on. One sign-in is one family of refresh tokens; the family of the caller's own
// cookie is "this device". Signing devices out needs a step-up code (see StepUpService) and tells the owner by e-mail.
import { Injectable } from '@nestjs/common';
import { describeDevice, type ActiveSessionList } from '@hrflow/shared';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../database/prisma.service.js';
import { MailQueue } from '../mail/mail.queue.js';
import { isDemoRequest } from '../tenancy/request-context.js';
import type { SessionOwner } from './refresh-token.service.js';
import { SessionService, type StartedSession } from './session.service.js';
import { digestOf } from './token-hash.js';

@Injectable()
export class ActiveSessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly mails: MailQueue,
  ) {}

  async list(owner: SessionOwner, token: string): Promise<ActiveSessionList> {
    const current = await this.own(owner, token);
    // The newest unused token of each family; the others of it are already spent.
    const live = await this.prisma.refreshToken.findMany({
      where: {
        ...{ ...owner, revokedAt: null, usedAt: null, expiresAt: { gt: new Date() } },
        // Demo accounts are shared by strangers: each sees only their own visit.
        ...(isDemoRequest() ? { familyId: current.familyId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      distinct: ['familyId'],
    });
    const starts = await this.prisma.refreshToken.groupBy({
      by: ['familyId'],
      where: { ...owner, familyId: { in: live.map((row) => row.familyId) } },
      _min: { createdAt: true },
    });
    const startOf = new Map(starts.map((row) => [row.familyId, row._min.createdAt]));
    const items = live.map((row) => ({
      id: row.familyId,
      device: describeDevice(isDemoRequest() ? null : row.userAgent),
      current: row.familyId === current.familyId,
      startedAt: (startOf.get(row.familyId) ?? row.createdAt).toISOString(),
      lastUsedAt: row.createdAt.toISOString(),
    }));
    return { items: items.sort((first, second) => Number(second.current) - Number(first.current)) };
  }

  /** Ends every other sign-in, access tokens included, and gives this device a new session. */
  async signOutOthers(
    owner: SessionOwner,
    token: string,
    device: string | null,
  ): Promise<StartedSession> {
    const { persistent } = await this.own(owner, token);
    const { userId, companyId } = owner;
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId, companyId },
        data: { passwordChangedAt: now },
      }),
      this.prisma.auditLog.create({
        data: {
          ...{ companyId, actorId: userId, entityId: userId },
          action: 'session.others_signed_out',
          entityType: 'account',
        },
      }),
    ]);
    const started = await this.startAgain(owner, { persistent, device });
    await this.tell(owner, { endedDevice: undefined, at: now });
    return started;
  }

  /**
   * Ends one other sign-in. Only the caller's own families qualify, and never this device: anything else answers
   * NOT_FOUND, so another person's session ids reveal nothing.
   */
  async signOutOne(owner: SessionOwner, token: string, familyId: string): Promise<void> {
    const current = await this.own(owner, token);
    if (familyId === current.familyId) throw new ApiException('NOT_FOUND');
    const target = await this.prisma.refreshToken.findFirst({
      where: { ...owner, familyId, revokedAt: null },
      orderBy: { createdAt: 'desc' },
      select: { userAgent: true },
    });
    if (!target) throw new ApiException('NOT_FOUND');
    const now = new Date();
    const { userId, companyId } = owner;
    await this.prisma.$transaction([
      this.prisma.refreshToken.updateMany({
        where: { ...owner, familyId, revokedAt: null },
        data: { revokedAt: now },
      }),
      this.prisma.auditLog.create({
        data: {
          ...{ companyId, actorId: userId, entityId: familyId },
          action: 'session.device_signed_out',
          entityType: 'session',
        },
      }),
    ]);
    await this.tell(owner, { endedDevice: target.userAgent, at: now });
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

  private async tell(
    { userId }: SessionOwner,
    { endedDevice, at }: { endedDevice: string | null | undefined; at: Date },
  ): Promise<void> {
    await this.mails.addQuietly([
      {
        kind: 'account',
        type: 'sessionsEnded',
        userId,
        at: at.toISOString(),
        ...(endedDevice === undefined ? {} : { endedDevice }),
      },
    ]);
  }

  private async own(owner: SessionOwner, token: string) {
    const stored = await this.prisma.refreshToken.findFirst({
      where: { ...owner, tokenHash: digestOf(token), revokedAt: null },
    });
    if (!stored) throw new ApiException('SESSION_EXPIRED');
    return stored;
  }
}
