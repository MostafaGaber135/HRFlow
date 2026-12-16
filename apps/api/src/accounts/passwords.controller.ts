// /api/auth/password: ask for a code, confirm it, choose a new password. Public and rate limited; asking always
// gets the same answer, whether or not the address has an account. Invited employees use the same three steps.
import { Body, Controller, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import {
  forgotPasswordSchema,
  otpCheckSchema,
  passwordResetSchema,
  type ForgotPasswordInput,
  type OtpChallenge,
  type OtpCheckInput,
  type PasswordPass,
  type PasswordResetInput,
} from '@hrflow/shared';
import type { Request } from 'express';
import { AUTH_RATE_RULES, throttleKeys } from '../auth/auth-throttle.js';
import { Public } from '../auth/public.decorator.js';
import { ApiException } from '../common/api-exception.js';
import { clientIpOf, localeOf } from '../common/request-details.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { RateLimiter } from '../security/rate-limiter.js';
import { PasswordResetService } from './password-reset.service.js';

@Controller('auth/password')
export class PasswordsController {
  constructor(
    private readonly limiter: RateLimiter,
    private readonly passwords: PasswordResetService,
  ) {}

  @Public()
  @Post('forgot')
  @HttpCode(HttpStatus.ACCEPTED)
  forgot(
    @Body(new ZodValidationPipe(forgotPasswordSchema)) { email, locale }: ForgotPasswordInput,
    @Req() request: Request,
  ): Promise<OtpChallenge> {
    return this.passwords.requestCode(email, localeOf(request, locale), clientIpOf(request));
  }

  @Public()
  @Post('verify')
  @HttpCode(HttpStatus.OK)
  verify(
    @Body(new ZodValidationPipe(otpCheckSchema)) input: OtpCheckInput,
    @Req() request: Request,
  ): Promise<PasswordPass> {
    return this.passwords.confirmCode(input, clientIpOf(request));
  }

  @Public()
  @Post('reset')
  @HttpCode(HttpStatus.NO_CONTENT)
  async reset(
    @Body(new ZodValidationPipe(passwordResetSchema)) input: PasswordResetInput,
    @Req() request: Request,
  ): Promise<void> {
    const { allowed, retryAfterSeconds } = await this.limiter.hit(
      throttleKeys.resetIp(clientIpOf(request)),
      AUTH_RATE_RULES.passwordResetPerIp,
    );
    if (!allowed) throw new ApiException('RATE_LIMITED', undefined, retryAfterSeconds);
    await this.passwords.setPassword({ ...input, locale: localeOf(request, input.locale) });
  }
}
