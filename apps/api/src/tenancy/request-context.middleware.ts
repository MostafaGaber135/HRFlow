// Opens an empty request context around every request so guards can record the caller's tenant in it.
// Applied to all routes in AppModule.configure().
import { Injectable, type NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { runWithRequestContext } from './request-context.js';

@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(_request: Request, _response: Response, next: NextFunction): void {
    runWithRequestContext({}, next);
  }
}
