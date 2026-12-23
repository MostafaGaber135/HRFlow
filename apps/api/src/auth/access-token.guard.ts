// Global guard: every route needs a valid Bearer access token unless marked @Public(). It re-checks that the
// user still exists and is active, loads their current permissions, and records caller and tenant in the context.
import { Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../database/prisma.service.js';
import { DemoPolicy } from '../demo/demo-policy.js';
import { currentRequestContext } from '../tenancy/request-context.js';
import { AccessTokenService, type AccessClaims } from './access-token.service.js';
import type { AuthenticatedRequest } from './authenticated-user.js';
import { knownPermissions } from './known-permissions.js';
import { IS_PUBLIC } from './public.decorator.js';

const BEARER_PREFIX = 'Bearer ';

function bearerToken(request: AuthenticatedRequest): string | undefined {
  const header = request.headers.authorization;
  return header?.startsWith(BEARER_PREFIX) ? header.slice(BEARER_PREFIX.length) : undefined;
}

/** A new password ends every older session at once, not only when its access token runs out. */
function issuedBefore({ issuedAt }: AccessClaims, passwordChangedAt: Date | null): boolean {
  return passwordChangedAt !== null && issuedAt < passwordChangedAt;
}

@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: AccessTokenService,
    private readonly prisma: PrismaService,
    private readonly demo: DemoPolicy,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = bearerToken(request);
    const claims = token ? await this.tokens.verify(token) : null;
    if (!claims) throw new ApiException('UNAUTHENTICATED');
    const user = await this.prisma.user.findFirst({
      where: { id: claims.userId, companyId: claims.companyId, status: 'active' },
      select: {
        id: true,
        companyId: true,
        passwordChangedAt: true,
        role: { select: { key: true, permissions: { select: { permissionKey: true } } } },
      },
    });
    if (!user || issuedBefore(claims, user.passwordChangedAt))
      throw new ApiException('UNAUTHENTICATED');
    if (claims.sessionId && !(await this.isLive(claims.sessionId, user.id)))
      throw new ApiException('UNAUTHENTICATED');
    request.user = {
      id: user.id,
      companyId: user.companyId,
      roleKey: user.role.key,
      permissions: knownPermissions(user.role.permissions.map((grant) => grant.permissionKey)),
    };
    const requestContext = currentRequestContext();
    if (!requestContext)
      throw new Error('Request context is missing: RequestContextMiddleware must run first');
    Object.assign(requestContext, {
      userId: user.id,
      companyId: user.companyId,
      demo: await this.demo.isDemoCompany(user.companyId),
    });
    return true;
  }

  /** A device signed out on its own (from another device's list) loses its access token at once. */
  private async isLive(sessionId: string, userId: string): Promise<boolean> {
    const live = await this.prisma.refreshToken.findFirst({
      where: { familyId: sessionId, userId, revokedAt: null },
      select: { userAgent: true },
    });
    return live !== null && !this.demo.isLeftOver(live.userAgent);
  }
}
