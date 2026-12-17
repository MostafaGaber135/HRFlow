// Turns a verified user into a full session: a new refresh token (cookie) plus an access token and the
// SessionUser (response body). Shared by sign-in, sign-up, refresh and password change.
import { Injectable } from '@nestjs/common';
import type { Session } from '@hrflow/shared';
import { AccessTokenService } from './access-token.service.js';
import type { IssuedRefreshToken, SessionOptions, SessionOwner } from './refresh-token.service.js';
import { RefreshTokenService } from './refresh-token.service.js';
import { SessionUserReader } from './session-user.reader.js';

export interface StartedSession {
  session: Session;
  refresh: IssuedRefreshToken;
}

@Injectable()
export class SessionService {
  constructor(
    private readonly accessTokens: AccessTokenService,
    private readonly refreshTokens: RefreshTokenService,
    private readonly users: SessionUserReader,
  ) {}

  async start(owner: SessionOwner, options: SessionOptions): Promise<StartedSession> {
    return this.complete(await this.refreshTokens.issue(owner, options));
  }

  async refresh(token: string): Promise<StartedSession> {
    return this.complete(await this.refreshTokens.rotate(token));
  }

  signOut(token: string): Promise<void> {
    return this.refreshTokens.revokeByToken(token);
  }

  private async complete(refresh: IssuedRefreshToken): Promise<StartedSession> {
    const user = await this.users.read(refresh.userId, refresh.companyId);
    const accessToken = await this.accessTokens.sign({
      userId: refresh.userId,
      companyId: refresh.companyId,
      sessionId: refresh.familyId,
    });
    return {
      refresh,
      session: { accessToken, expiresIn: this.accessTokens.lifetimeSeconds, user },
    };
  }
}
