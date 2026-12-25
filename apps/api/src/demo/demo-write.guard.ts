// In the public demo nothing can be changed, except by the routes marked @AllowedInDemo(). A route added later is
// closed until somebody decides otherwise. Runs after AccessTokenGuard, which knows whose company the request is for.
import { Injectable, SetMetadata, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../database/prisma.service.js';
import { isDemoRequest } from '../tenancy/request-context.js';
import { DEMO_DATA_LOCK } from './demo-policy.js';

const ALLOWED_IN_DEMO = 'hrflow:allowed-in-demo';
const READING = new Set(['GET', 'HEAD', 'OPTIONS']);

/** The route may write in the demo. It must not store anything a visitor typed, uploaded or is known by. */
export const AllowedInDemo = () => SetMetadata(ALLOWED_IN_DEMO, true);

@Injectable()
export class DemoWriteGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!isDemoRequest()) return true;
    if (READING.has(context.switchToHttp().getRequest<Request>().method)) return true;
    if (!this.reflector.get<boolean | undefined>(ALLOWED_IN_DEMO, context.getHandler()))
      throw new ApiException('DEMO_READ_ONLY');
    // While the data is being put back, a change waits for the new data instead of getting lost with the old.
    await this.prisma.$executeRaw`SELECT pg_advisory_xact_lock_shared(${DEMO_DATA_LOCK})`;
    return true;
  }
}
