// The signed-in person's own security: devices and password. Under /api/auth because only these paths receive the
// refresh cookie, which tells this device from the others.
import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import {
  AUTH_COOKIE_NAMES,
  passwordChangeSchema,
  type ActiveSessionList,
  type PasswordChangeInput,
  type Session,
} from '@hrflow/shared';
import type { Request, Response } from 'express';
import { AnyAuthenticated } from '../authorization/authorization-policy.js';
import { ApiException } from '../common/api-exception.js';
import { deviceOf } from '../common/request-details.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { ActiveSessionsService } from './active-sessions.service.js';
import { readCookie, setAuthCookies } from './auth-cookies.js';
import { CurrentUser, type AuthenticatedUser } from './authenticated-user.js';
import { PasswordChangeService } from './password-change.service.js';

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
  ) {}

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
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Session> {
    const started = await this.sessions.signOutOthers(
      ownerOf(user),
      refreshTokenOf(request),
      deviceOf(request),
    );
    setAuthCookies(response, started.refresh);
    return started.session;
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
    await this.passwords.change(user, input);
    const started = await this.sessions.startAgain(owner, {
      persistent,
      device: deviceOf(request),
    });
    setAuthCookies(response, started.refresh);
    return started.session;
  }
}
