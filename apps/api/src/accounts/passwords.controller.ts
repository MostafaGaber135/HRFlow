// /api/auth/password: ask for a reset link, and set a password with a link from an e-mail. Both are public and
// rate limited; asking always gets the same answer, whether or not the address has an account.
import { Body, Controller, HttpCode, HttpStatus, Logger, Post, Req } from '@nestjs/common';
import {
  forgotPasswordSchema,
  passwordResetSchema,
  type ForgotPasswordInput,
  type PasswordResetInput,
} from '@hrflow/shared';
import type { Request } from 'express';
import { AUTH_RATE_RULES, throttleKeys } from '../auth/auth-throttle.js';
import { Public } from '../auth/public.decorator.js';
import { ApiException } from '../common/api-exception.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { PrismaService } from '../database/prisma.service.js';
import { RateLimiter, type RateDecision } from '../security/rate-limiter.js';
import { PasswordLinkService } from './password-link.service.js';
import { PasswordMailQueue } from './password-mail.queue.js';

function assertAllowed({ allowed, retryAfterSeconds }: RateDecision): void {
  if (!allowed) throw new ApiException('RATE_LIMITED', undefined, retryAfterSeconds);
}

@Controller('auth/password')
export class PasswordsController {
  private readonly logger = new Logger(PasswordsController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly limiter: RateLimiter,
    private readonly links: PasswordLinkService,
    private readonly mails: PasswordMailQueue,
  ) {}

  @Public()
  @Post('forgot')
  @HttpCode(HttpStatus.NO_CONTENT)
  async forgot(
    @Body(new ZodValidationPipe(forgotPasswordSchema)) { email }: ForgotPasswordInput,
    @Req() request: Request,
  ): Promise<void> {
    const ip = request.ip ?? 'unknown';
    assertAllowed(
      await this.limiter.hit(throttleKeys.forgotIp(ip), AUTH_RATE_RULES.forgotPasswordPerIp),
    );
    const perEmail = await this.limiter.hit(
      throttleKeys.forgotEmail(email),
      AUTH_RATE_RULES.forgotPasswordPerEmail,
    );
    const user = await this.prisma.user.findFirst({
      where: { email, status: 'active' },
      select: { id: true },
    });
    // The answer never says why nothing is sent, so the log does, without the address.
    if (!perEmail.allowed)
      this.logger.warn('No reset mail: too many requests for one address within an hour');
    else if (!user) this.logger.warn('No reset mail: the address has no active account');
    const userId = perEmail.allowed ? (user?.id ?? null) : null;
    await this.mails.add({ userId, purpose: 'reset' });
  }

  @Public()
  @Post('reset')
  @HttpCode(HttpStatus.NO_CONTENT)
  async reset(
    @Body(new ZodValidationPipe(passwordResetSchema)) input: PasswordResetInput,
    @Req() request: Request,
  ): Promise<void> {
    const ip = request.ip ?? 'unknown';
    assertAllowed(
      await this.limiter.hit(throttleKeys.resetIp(ip), AUTH_RATE_RULES.passwordResetPerIp),
    );
    await this.links.setPassword(input);
  }
}
