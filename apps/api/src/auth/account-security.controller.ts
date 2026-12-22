// The signed-in person's own security: devices and password. Under /api/auth because only these paths receive the
// refresh cookie, which tells this device from the others. Every change here needs the current password and a fresh
// code from the account's own mailbox (POST auth/step-up first), so a stolen password cannot lock the owner out.
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import {
  AUTH_COOKIE_NAMES,
  passwordChangeSchema,
  sessionSignOutSchema,
  stepUpRequestSchema,
  type ActiveSessionList,
  type OtpChallenge,
  type PasswordChangeInput,
  type Session,
  type SessionSignOutInput,
  type StepUpRequest,
} from '@hrflow/shared';
import type { Request, Response } from 'express';
import { AnyAuthenticated } from '../authorization/authorization-policy.js';
import { ApiException } from '../common/api-exception.js';
import { clientIpOf, deviceOf, localeOf } from '../common/request-details.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { ActiveSessionsService } from './active-sessions.service.js';
import { readCookie, setAuthCookies } from './auth-cookies.js';
import { CurrentUser, type AuthenticatedUser } from './authenticated-user.js';
import { PasswordChangeService } from './password-change.service.js';
import { StepUpService } from './step-up.service.js';

function refreshTokenOf(request: Request): string {
  const token = readCookie(request, AUTH_COOKIE_NAMES.refreshToken);
  if (!token) throw new ApiException('SESSION_EXPIRED');
  return token;
}

const ownerOf = ({ id, companyId }: AuthenticatedUser) => ({ userId: id, companyId });

@Controller('auth')
@AnyAuthenticated()
export class AccountSecurityController {
  constructor(
    private readonly sessions: ActiveSessionsService,
    private readonly passwords: PasswordChangeService,
    private readonly stepUp: StepUpService,
  ) {}

  /** Checks the current password and mails a code for one change to the account's own address. */
  @Post('step-up')
  @HttpCode(HttpStatus.ACCEPTED)
  requestStepUp(
    @Body(new ZodValidationPipe(stepUpRequestSchema)) input: StepUpRequest,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<OtpChallenge> {
    return this.stepUp.request(user, input, localeOf(request, input.locale), clientIpOf(request));
  }

  @Get('sessions')
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<ActiveSessionList> {
    return this.sessions.list(ownerOf(user), refreshTokenOf(request));
  }

  @Post('sessions/sign-out-others')
  @HttpCode(HttpStatus.OK)
  async signOutOthers(
    @Body(new ZodValidationPipe(sessionSignOutSchema)) { stepUp }: SessionSignOutInput,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Session> {
    const token = refreshTokenOf(request);
    await this.sessions.isPersistent(ownerOf(user), token);
    await this.stepUp.verify(user, 'sign_out_others', stepUp, clientIpOf(request));
    const started = await this.sessions.signOutOthers(ownerOf(user), token, deviceOf(request));
    setAuthCookies(response, started.refresh);
    return started.session;
  }

  /** Signs one other device out; this device is not in reach here. */
  @Post('sessions/:id/sign-out')
  @HttpCode(HttpStatus.NO_CONTENT)
  async signOutOne(
    @Param('id', new ParseUUIDPipe()) familyId: string,
    @Body(new ZodValidationPipe(sessionSignOutSchema)) { stepUp }: SessionSignOutInput,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ): Promise<void> {
    await this.stepUp.verify(user, 'sign_out_device', stepUp, clientIpOf(request));
    await this.sessions.signOutOne(ownerOf(user), refreshTokenOf(request), familyId);
  }

  /** A new password ends every session, so this device gets a new one in the answer. */
  @Post('password/change')
  @HttpCode(HttpStatus.OK)
  async changePassword(
    @Body(new ZodValidationPipe(passwordChangeSchema)) input: PasswordChangeInput,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Session> {
    const owner = ownerOf(user);
    const persistent = await this.sessions.isPersistent(owner, refreshTokenOf(request));
    await this.passwords.assertCurrent(user, input.currentPassword, 'change_password');
    await this.stepUp.verify(user, 'change_password', input.stepUp, clientIpOf(request));
    await this.passwords.change(user, input);
    const started = await this.sessions.startAgain(owner, {
      persistent,
      device: deviceOf(request),
    });
    setAuthCookies(response, started.refresh);
    return started.session;
  }
}
