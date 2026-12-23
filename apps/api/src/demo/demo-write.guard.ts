// In the public demo nothing can be changed, except by the routes marked @AllowedInDemo(). A route added later is
// closed until somebody decides otherwise. Runs after AccessTokenGuard, which knows whose company the request is for.
import { Injectable, SetMetadata, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ApiException } from '../common/api-exception.js';
import { isDemoRequest } from '../tenancy/request-context.js';

const ALLOWED_IN_DEMO = 'hrflow:allowed-in-demo';
const READING = new Set(['GET', 'HEAD', 'OPTIONS']);

/** The route may write in the demo. It must not store anything a visitor typed, uploaded or is known by. */
export const AllowedInDemo = () => SetMetadata(ALLOWED_IN_DEMO, true);

@Injectable()
export class DemoWriteGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (!isDemoRequest()) return true;
    if (READING.has(context.switchToHttp().getRequest<Request>().method)) return true;
    if (this.reflector.get<boolean | undefined>(ALLOWED_IN_DEMO, context.getHandler())) return true;
    throw new ApiException('DEMO_READ_ONLY');
  }
}
