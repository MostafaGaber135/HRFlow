// Short-lived access tokens (HS256 JWT, 15 minutes by default) carrying only the user id and company id.
// The web keeps them in memory; AccessTokenGuard verifies them and re-checks the user in the database.
import { Inject, Injectable } from '@nestjs/common';
import { jwtVerify, SignJWT } from 'jose';
import { ENVIRONMENT, type Environment } from '../config/environment.js';

const ISSUER = 'hrflow-api';
const AUDIENCE = 'hrflow-web';
const ALGORITHM = 'HS256';

export interface AccessClaims {
  userId: string;
  companyId: string;
}

@Injectable()
export class AccessTokenService {
  private readonly key: Uint8Array;

  constructor(@Inject(ENVIRONMENT) private readonly environment: Environment) {
    this.key = new TextEncoder().encode(environment.JWT_ACCESS_SECRET);
  }

  get lifetimeSeconds(): number {
    return this.environment.ACCESS_TOKEN_TTL_SECONDS;
  }

  sign(claims: AccessClaims): Promise<string> {
    return new SignJWT({ cid: claims.companyId })
      .setProtectedHeader({ alg: ALGORITHM })
      .setSubject(claims.userId)
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(`${String(this.lifetimeSeconds)}s`)
      .sign(this.key);
  }

  /** Returns null for any invalid, expired or tampered token; callers answer UNAUTHENTICATED. */
  async verify(token: string): Promise<AccessClaims | null> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        algorithms: [ALGORITHM],
        issuer: ISSUER,
        audience: AUDIENCE,
      });
      if (typeof payload.sub !== 'string' || typeof payload.cid !== 'string') return null;
      return { userId: payload.sub, companyId: payload.cid };
    } catch {
      return null;
    }
  }
}
