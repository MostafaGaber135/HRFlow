// /api/auth: sign-up, sign-in, refresh, sign-out and me. Thin: validates with the shared schemas, calls a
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
  signInSchema,
  signUpSchema,
  type Session,
  type SessionUser,
  type SignInInput,
  type SignUpInput,
} from '@hrflow/shared';
import type { Request, Response } from 'express';
import { ApiException } from '../common/api-exception.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { RateLimiter } from '../security/rate-limiter.js';
import { clearAuthCookies, readCookie, setAuthCookies } from './auth-cookies.js';
import { AUTH_RATE_RULES, throttleKeys } from './auth-throttle.js';
import { AnyAuthenticated } from '../authorization/authorization-policy.js';
import { CurrentUser, type AuthenticatedUser } from './authenticated-user.js';
import { CsrfGuard, RequireCsrfToken } from './csrf.guard.js';
import { Public } from './public.decorator.js';
import { SessionUserReader } from './session-user.reader.js';
import { SessionService, type StartedSession } from './session.service.js';
import { SignInService } from './sign-in.service.js';
import { SignUpService } from './sign-up.service.js';

function clientIpOf(request: Request): string {
  return request.ip ?? 'unknown';
}

function respondWithSession(response: Response, started: StartedSession): Session {
  setAuthCookies(response, started.refresh);
  return started.session;
}

@Controller('auth')
@UseGuards(CsrfGuard)
export class AuthController {
  constructor(
    private readonly signInService: SignInService,
    private readonly signUpService: SignUpService,
    private readonly sessions: SessionService,
    private readonly users: SessionUserReader,
    private readonly limiter: RateLimiter,
  ) {}

  @Public()
  @Post('sign-up')
  async signUp(
    @Body(new ZodValidationPipe(signUpSchema)) input: SignUpInput,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Session> {
    return respondWithSession(
      response,
      await this.signUpService.signUp(input, clientIpOf(request)),
    );
  }

  @Public()
  @Post('sign-in')
  @HttpCode(HttpStatus.OK)
  async signIn(
    @Body(new ZodValidationPipe(signInSchema)) input: SignInInput,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Session> {
    return respondWithSession(
      response,
      await this.signInService.signIn(input, clientIpOf(request)),
    );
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
