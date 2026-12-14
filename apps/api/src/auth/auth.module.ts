// Authentication: sign-up, sign-in, token refresh with rotation, sign-out, and the global AccessTokenGuard.
// Import once in AppModule; every other module gets authenticated routes by default.
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { PermissionsGuard } from '../authorization/permissions.guard.js';
import { AccessTokenGuard } from './access-token.guard.js';
import { AccessTokenService } from './access-token.service.js';
import { AuthController } from './auth.controller.js';
import { CsrfGuard } from './csrf.guard.js';
import { PasswordHasher } from './password-hasher.js';
import { RefreshTokenService } from './refresh-token.service.js';
import { SessionUserReader } from './session-user.reader.js';
import { SessionService } from './session.service.js';
import { SignInService } from './sign-in.service.js';
import { SignUpService } from './sign-up.service.js';

@Module({
  controllers: [AuthController],
  providers: [
    AccessTokenService,
    RefreshTokenService,
    PasswordHasher,
    SessionUserReader,
    SessionService,
    SignInService,
    SignUpService,
    CsrfGuard,
    // Order matters: Nest runs global guards in registration order, so identity is known before permissions.
    { provide: APP_GUARD, useClass: AccessTokenGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AuthModule {}
