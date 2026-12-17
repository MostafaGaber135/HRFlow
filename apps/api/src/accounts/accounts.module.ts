// Accounts without a session: forgotten passwords and accepting an invite.
import { Module } from '@nestjs/common';
import { PasswordHasher } from '../auth/password-hasher.js';
import { MailModule } from '../mail/mail.module.js';
import { OtpModule } from '../otp/otp.module.js';
import { InviteService } from './invite.service.js';
import { PasswordResetService } from './password-reset.service.js';
import { PasswordsController } from './passwords.controller.js';

@Module({
  imports: [MailModule, OtpModule],
  controllers: [PasswordsController],
  providers: [PasswordHasher, PasswordResetService, InviteService],
})
export class AccountsModule {}
