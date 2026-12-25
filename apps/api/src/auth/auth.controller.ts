// /api/auth: sign-up with an e-mailed code, sign-in, refresh, sign-out and me. Thin: validates with the shared schemas, calls a
// service, and moves the refresh token between the service and the httpOnly cookie.
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  AUTH_COOKIE_NAMES,
  otpCheckSchema,
  otpResendSchema,
  signInAlertSchema,
  signInSchema,
  signUpSchema,
  type OtpChallenge,
  type OtpCheckInput,
  type OtpResendInput,
  type Session,
  type SessionUser,
  type SignInAlertInput,
  type SignInInput,
  type SignInResult,
  type SignUpInput,
  type OtpMailState,
} from '@hrflow/shared';
import type { Request, Response } from 'express';
import { ApiException } from '../common/api-exception.js';
import { clientIpOf, deviceOf, localeOf } from '../common/request-details.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { MailQueue } from '../mail/mail.queue.js';
import { OtpService } from '../otp/otp.service.js';
import { RateLimiter } from '../security/rate-limiter.js';
import { AccountMailGuard } from './account-mail.guard.js';
import { clearAuthCookies, readCookie, setAuthCookies, setDeviceCookie } from './auth-cookies.js';
import { AUTH_RATE_RULES, throttleKeys } from './auth-throttle.js';
import { AnyAuthenticated } from '../authorization/authorization-policy.js';
import { CurrentUser, type AuthenticatedUser } from './authenticated-user.js';
import { CsrfGuard, RequireCsrfToken } from './csrf.guard.js';
import { KnownDevicesService } from './known-devices.service.js';
import { Public } from './public.decorator.js';
import { RegistrationService } from './registration.service.js';
import { SessionUserReader } from './session-user.reader.js';
import { SessionService, type StartedSession } from './session.service.js';
import { SignInService } from './sign-in.service.js';

function respondWithSession(response: Response, started: StartedSession): Session {
  setAuthCookies(response, started.refresh);
  return started.session;
}

@Controller('auth')
@UseGuards(CsrfGuard)
export class AuthController {
  constructor(
    private readonly signInService: SignInService,
    private readonly registrations: RegistrationService,
    private readonly otp: OtpService,
    private readonly mails: MailQueue,
    private readonly sessions: SessionService,
    private readonly users: SessionUserReader,
    private readonly limiter: RateLimiter,
    private readonly devices: KnownDevicesService,
  ) {}

  /** The session's cookies, and the device cookie of a browser that is now known for this person. */
  private async enter(
    request: Request,
    response: Response,
    started: StartedSession,
    accountCreated = false,
  ) {
    const { userId, companyId } = started.refresh;
    const seen = await this.devices.arrive(
      { userId, companyId },
      {
        deviceToken: readCookie(request, AUTH_COOKIE_NAMES.device),
        userAgent: deviceOf(request),
        accountCreated,
      },
    );
    setDeviceCookie(response, seen.token);
    return respondWithSession(response, started);
  }

  /** Always answers with a challenge; nothing is created before its code comes back. */
  @Public()
  @Post('sign-up')
  @UseGuards(AccountMailGuard)
  @HttpCode(HttpStatus.ACCEPTED)
  signUp(
    @Body(new ZodValidationPipe(signUpSchema)) input: SignUpInput,
    @Req() request: Request,
  ): Promise<OtpChallenge> {
    return this.registrations.start(input, clientIpOf(request));
  }

  @Public()
  @Post('verify-email')
  @UseGuards(AccountMailGuard)
  @HttpCode(HttpStatus.OK)
  async verifyEmail(
    @Body(new ZodValidationPipe(otpCheckSchema)) input: OtpCheckInput,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Session> {
    const { started, accountCreated } = await this.registrations.confirm(
      input,
      clientIpOf(request),
      deviceOf(request),
    );
    return this.enter(request, response, started, accountCreated);
  }

  /** Another code for any open challenge: sign-up, password reset or a new address. */
  @Public()
  @Post('resend-code')
  @UseGuards(AccountMailGuard)
  @HttpCode(HttpStatus.OK)
  async resendCode(
    @Body(new ZodValidationPipe(otpResendSchema)) { challengeId }: OtpResendInput,
    @Req() request: Request,
  ): Promise<OtpChallenge> {
    const challenge = await this.otp.reopen(challengeId, clientIpOf(request));
    await this.mails.add({ kind: 'otp', challengeId });
    return challenge;
  }

  /** Whether the e-mail with the code went out. Says nothing about the address: unknown ones read as sent. */
  @Public()
  @Post('code-mail')
  @UseGuards(AccountMailGuard)
  @HttpCode(HttpStatus.OK)
  codeMail(
    @Body(new ZodValidationPipe(otpResendSchema)) { challengeId }: OtpResendInput,
    @Req() request: Request,
  ): Promise<OtpMailState> {
    return this.otp.mailState(challengeId, clientIpOf(request));
  }

  @Public()
  @Post('sign-in')
  @HttpCode(HttpStatus.OK)
  async signIn(
    @Body(new ZodValidationPipe(signInSchema)) input: SignInInput,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SignInResult> {
    const result = await this.signInService.signIn(input, {
      clientIp: clientIpOf(request),
      device: deviceOf(request),
      locale: localeOf(request, input.locale),
    });
    return 'session' in result ? this.enter(request, response, result) : { verification: result };
  }

  /** The "This wasn't me" button of the new-sign-in e-mail. Works once; unknown and used links answer alike. */
  @Public()
  @Post('not-me')
  @UseGuards(AccountMailGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async notMe(
    @Body(new ZodValidationPipe(signInAlertSchema)) { token }: SignInAlertInput,
    @Req() request: Request,
  ): Promise<void> {
    const attempt = await this.limiter.hit(
      throttleKeys.signInAlertIp(clientIpOf(request)),
      AUTH_RATE_RULES.signInAlertsPerIp,
    );
    if (!attempt.allowed)
      throw new ApiException('RATE_LIMITED', undefined, attempt.retryAfterSeconds);
    await this.devices.disown(token);
  }

  @Public()
  @RequireCsrfToken()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Session> {
    const attempt = await this.limiter.hit(
      throttleKeys.refreshIp(clientIpOf(request)),
      AUTH_RATE_RULES.refreshPerIp,
    );
    if (!attempt.allowed)
      throw new ApiException('RATE_LIMITED', undefined, attempt.retryAfterSeconds);
    const token = readCookie(request, AUTH_COOKIE_NAMES.refreshToken);
    if (!token) throw new ApiException('SESSION_EXPIRED');
    try {
      return respondWithSession(response, await this.sessions.refresh(token));
    } catch (error) {
      clearAuthCookies(response);
      throw error;
    }
  }

  @Public()
  @RequireCsrfToken()
  @Post('sign-out')
  @HttpCode(HttpStatus.NO_CONTENT)
  async signOut(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const token = readCookie(request, AUTH_COOKIE_NAMES.refreshToken);
    if (token) await this.sessions.signOut(token);
    clearAuthCookies(response);
  }

  @Get('me')
  @AnyAuthenticated()
  me(@CurrentUser() user: AuthenticatedUser): Promise<SessionUser> {
    return this.users.read(user.id, user.companyId);
  }
}
