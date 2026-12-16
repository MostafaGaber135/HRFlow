// Account links by e-mail: invites for new employees and password resets. Other modules inject PasswordMailQueue
// to send a link; setting the password happens in PasswordsController.
import { Module } from '@nestjs/common';
import { PasswordHasher } from '../auth/password-hasher.js';
import { MailCheck } from './mail-check.js';
import { MailTransport } from './mail-transport.js';
import { PasswordLinkService } from './password-link.service.js';
import { PasswordMailQueue } from './password-mail.queue.js';
import { PasswordsController } from './passwords.controller.js';

@Module({
  controllers: [PasswordsController],
  providers: [MailCheck, MailTransport, PasswordHasher, PasswordLinkService, PasswordMailQueue],
  exports: [PasswordMailQueue],
})
export class AccountsModule {}
