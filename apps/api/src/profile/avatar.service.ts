// Profile pictures: stored privately per company under random names and handed out only to people of that company.
import { join } from 'node:path';
import type { Readable } from 'node:stream';
import { Inject, Injectable } from '@nestjs/common';
import type { AvatarIndex } from '@hrflow/shared';
import { AUTH_RATE_RULES, throttleKeys } from '../auth/auth-throttle.js';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ApiException } from '../common/api-exception.js';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { AttachmentStorage } from '../leave/attachment-storage.js';
import { RateLimiter } from '../security/rate-limiter.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import { TenantPrismaService } from '../tenancy/tenant-prisma.service.js';
import { toAvatar } from './avatar-image.js';

const FOLDER = 'avatars';

@Injectable()
export class AvatarService {
  private readonly storage: AttachmentStorage;

  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly limiter: RateLimiter,
    @Inject(ENVIRONMENT) { UPLOAD_DIR }: Environment,
  ) {
    this.storage = new AttachmentStorage({ UPLOAD_DIR: join(UPLOAD_DIR, FOLDER) });
  }

  async save({ id }: AuthenticatedUser, upload: Buffer): Promise<void> {
    const { allowed, retryAfterSeconds } = await this.limiter.hit(
      throttleKeys.avatarUpload(id),
      AUTH_RATE_RULES.avatarUploadsPerUser,
    );
    if (!allowed) throw new ApiException('RATE_LIMITED', undefined, retryAfterSeconds);
    const key = await this.storage.save(requireCompanyId(), await toAvatar(upload));
    await this.replace(id, key.slice(key.indexOf('/') + 1));
  }

  async remove({ id }: AuthenticatedUser): Promise<void> {
    await this.replace(id, null);
  }

  async index(): Promise<AvatarIndex> {
    const people = await this.tenant.db.user.findMany({
      where: { avatarKey: { not: null } },
      select: { id: true, avatarKey: true },
    });
    return {
      versions: Object.fromEntries(people.map((person) => [person.id, person.avatarKey ?? ''])),
    };
  }

  /** The tenant client only finds people of the caller's company; everyone else is "not found". */
  async open(userId: string): Promise<Readable> {
    const person = await this.tenant.db.user.findFirst({
      where: { id: userId },
      select: { avatarKey: true },
    });
    if (!person?.avatarKey) throw new ApiException('NOT_FOUND');
    return this.storage.open(`${requireCompanyId()}/${person.avatarKey}`);
  }

  private async replace(userId: string, avatarKey: string | null): Promise<void> {
    const before = await this.tenant.db.user.findFirstOrThrow({
      where: { id: userId },
      select: { avatarKey: true },
    });
    await this.tenant.db.user.update({ where: { id: userId }, data: { avatarKey } });
    if (before.avatarKey) await this.storage.remove(`${requireCompanyId()}/${before.avatarKey}`);
  }
}
