// Short-lived access tokens (HS256 JWT, 15 minutes by default) carrying the user, company and sign-in (session) ids.
// The web keeps them in memory; AccessTokenGuard verifies them and re-checks the user in the database.
import { Inject, Injectable } from '@nestjs/common';
import { jwtVerify, SignJWT } from 'jose';
import { ENVIRONMENT, type Environment } from '../config/environment.js';

const ISSUER = 'hrflow-api';
const AUDIENCE = 'hrflow-web';
const ALGORITHM = 'HS256';
/** JWT counts in seconds; the fraction is kept so that a password change can tell tokens apart exactly. */
const MILLISECONDS_PER_SECOND = 1000;

export interface TokenOwner {
  userId: string;
  companyId: string;
}

export interface TokenClaims extends TokenOwner {
  /** The refresh-token family this token was issued with; signing that device out ends the token at once. */
  sessionId: string;
}

export interface AccessClaims extends TokenOwner {
  issuedAt: Date;
  /** Missing only in tokens issued before session ids existed; they run out within minutes. */
  sessionId?: string;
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

  sign(claims: TokenClaims): Promise<string> {
    return new SignJWT({ cid: claims.companyId, sid: claims.sessionId })
      .setProtectedHeader({ alg: ALGORITHM })
      .setSubject(claims.userId)
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setIssuedAt(Date.now() / MILLISECONDS_PER_SECOND)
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
      const { sub, cid, sid, iat } = payload;
      if (typeof sub !== 'string' || typeof cid !== 'string' || iat === undefined) return null;
      return {
        userId: sub,
        companyId: cid,
        issuedAt: new Date(Math.round(iat * MILLISECONDS_PER_SECOND)),
        ...(typeof sid === 'string' ? { sessionId: sid } : {}),
      };
    } catch {
      return null;
    }
  }
}
