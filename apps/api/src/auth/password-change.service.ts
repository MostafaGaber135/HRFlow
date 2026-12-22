// Changing the password while signed in: asks for the current one, ends every session and tells the person by
// e-mail. Wrong answers are counted, so an open browser cannot be used to guess the password.
import { Injectable } from '@nestjs/common';
import type { PasswordChangeInput, StepUpAction } from '@hrflow/shared';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../database/prisma.service.js';
import { MailQueue } from '../mail/mail.queue.js';
import type { AuthenticatedUser } from './authenticated-user.js';
import { PasswordHasher } from './password-hasher.js';
import { StepUpAttempts } from './step-up-attempts.js';

@Injectable()
export class PasswordChangeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: PasswordHasher,
    private readonly attempts: StepUpAttempts,
    private readonly mails: MailQueue,
  ) {}

  /** Throws WRONG_PASSWORD unless `password` is the person's current one. Wrong ones count against `action`. */
  assertCurrent({ id }: AuthenticatedUser, password: string, action: StepUpAction): Promise<void> {
    return this.attempts.run(id, action, async () => {
      const user = await this.prisma.user.findUnique({
        where: { id },
        select: { passwordHash: true },
      });
      if (!(await this.hasher.verifyOrBurn(user?.passwordHash, password)))
        throw new ApiException('WRONG_PASSWORD');
    });
  }

  async change(
    actor: AuthenticatedUser,
    { currentPassword, newPassword, locale }: PasswordChangeInput,
  ): Promise<void> {
    await this.assertCurrent(actor, currentPassword, 'change_password');
    const passwordHash = await this.hasher.hash(newPassword);
    const { id: userId, companyId } = actor;
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId, companyId },
        data: { passwordHash, passwordChangedAt: new Date() },
      }),
      // A reset somebody had already started must not undo this choice.
      this.prisma.passwordToken.deleteMany({ where: { userId, usedAt: null } }),
      this.prisma.auditLog.create({
        data: {
          ...{ companyId, actorId: userId, entityId: userId },
          action: 'account.password_changed',
          entityType: 'account',
        },
      }),
    ]);
    await this.mails.addQuietly([{ kind: 'account', type: 'passwordChanged', userId, locale }]);
  }
}
