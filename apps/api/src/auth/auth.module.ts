// Authentication: sign-up, sign-in, token refresh with rotation, sign-out, and the global AccessTokenGuard.
// Import once in AppModule; every other module gets authenticated routes by default.
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { PermissionsGuard } from '../authorization/permissions.guard.js';
import { DemoWriteGuard } from '../demo/demo-write.guard.js';
import { MailModule } from '../mail/mail.module.js';
import { OtpModule } from '../otp/otp.module.js';
import { AccessTokenGuard } from './access-token.guard.js';
import { AccessTokenService } from './access-token.service.js';
import { AccountSecurityController } from './account-security.controller.js';
import { ActiveSessionsService } from './active-sessions.service.js';
import { AuthController } from './auth.controller.js';
import { CsrfGuard } from './csrf.guard.js';
import { KnownDevicesService } from './known-devices.service.js';
import { PasswordChangeService } from './password-change.service.js';
import { StepUpAttempts } from './step-up-attempts.js';
import { PasswordHasher } from './password-hasher.js';
import { RefreshTokenService } from './refresh-token.service.js';
import { RegistrationService } from './registration.service.js';
import { SessionUserReader } from './session-user.reader.js';
import { SessionService } from './session.service.js';
import { SignInService } from './sign-in.service.js';
import { StepUpService } from './step-up.service.js';

@Module({
  imports: [MailModule, OtpModule],
  controllers: [AuthController, AccountSecurityController],
  providers: [
    AccessTokenService,
    RefreshTokenService,
    PasswordHasher,
    SessionUserReader,
    SessionService,
    SignInService,
    RegistrationService,
    ActiveSessionsService,
    PasswordChangeService,
    StepUpAttempts,
    StepUpService,
    KnownDevicesService,
    CsrfGuard,
    // Order matters: Nest runs global guards in registration order, so identity is known before permissions.
    { provide: APP_GUARD, useClass: AccessTokenGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_GUARD, useClass: DemoWriteGuard },
  ],
  exports: [PasswordChangeService, StepUpService, SessionService, PasswordHasher],
})
export class AuthModule {}
