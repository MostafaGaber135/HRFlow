// /api/demo: whether this server is the public demo and its sample company is there, the one-click sign-in, and the reset
// a host's timer calls (both 404 when it is not the demo).
import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import {
  demoSignInSchema,
  type DemoSignInInput,
  type DemoStatus,
  type Session,
} from '@hrflow/shared';
import type { Request, Response } from 'express';
import { setAuthCookies } from '../auth/auth-cookies.js';
import { Public } from '../auth/public.decorator.js';
import { sameSecret } from '../auth/token-hash.js';
import { ApiException } from '../common/api-exception.js';
import { clientIpOf } from '../common/request-details.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { DemoPolicy } from './demo-policy.js';
import { DemoPreparationService } from './demo-preparation.service.js';
import { DemoSignInService } from './demo-sign-in.service.js';

@Controller('demo')
export class DemoController {
  constructor(
    private readonly demo: DemoPolicy,
    private readonly signIns: DemoSignInService,
    private readonly data: DemoPreparationService,
    @Inject(ENVIRONMENT) private readonly environment: Environment,
  ) {}

  /** Asked by the sign-in page, which shows the three buttons only when the answer is yes. */
  @Public()
  @Get()
  async status(): Promise<DemoStatus> {
    if (!this.demo.isOn) return { enabled: false };
    const ready = await this.demo.isReady();
    if (!ready) this.data.createForVisitor();
    return {
      enabled: true,
      ready,
      accountMail: this.demo.offersAccountMail,
    };
  }

  /** GET, because that is what Vercel's cron sends, with `Authorization: Bearer <CRON_SECRET>`. */
  @Public()
  @Get('reset')
  async reset(@Headers('authorization') sent: string | undefined): Promise<{ reset: true }> {
    if (!this.demo.isOn) throw new ApiException('NOT_FOUND');
    if (!this.isFromTimer(sent)) throw new ApiException('UNAUTHENTICATED');
    if (!(await this.data.resetForTimer())) throw new ApiException('INTERNAL');
    return { reset: true };
  }

  private isFromTimer(sent = ''): boolean {
    const { CRON_SECRET } = this.environment;
    return CRON_SECRET !== undefined && sameSecret(sent, `Bearer ${CRON_SECRET}`);
  }

  @Public()
  @Post('sign-in')
  @HttpCode(HttpStatus.OK)
  async signIn(
    @Body(new ZodValidationPipe(demoSignInSchema)) { role }: DemoSignInInput,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<Session> {
    const started = await this.signIns.signIn(role, clientIpOf(request));
    setAuthCookies(response, started.refresh);
    return started.session;
  }
}
