// /api/demo: whether this server is the public demo, and the one-click sign-in (404 when it is not).
import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import {
  demoSignInSchema,
  type DemoSignInInput,
  type DemoStatus,
  type Session,
} from '@hrflow/shared';
import type { Request, Response } from 'express';
import { setAuthCookies } from '../auth/auth-cookies.js';
import { Public } from '../auth/public.decorator.js';
import { clientIpOf } from '../common/request-details.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DemoPolicy } from './demo-policy.js';
import { DemoSignInService } from './demo-sign-in.service.js';

@Controller('demo')
export class DemoController {
  constructor(
    private readonly demo: DemoPolicy,
    private readonly signIns: DemoSignInService,
  ) {}

  /** Asked by the sign-in page, which shows the three buttons only when the answer is yes. */
  @Public()
  @Get()
  status(): DemoStatus {
    return { enabled: this.demo.isOn };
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
