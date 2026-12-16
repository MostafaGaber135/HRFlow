// E-mail: other modules inject MailQueue and say which message goes to whom.
import { Module } from '@nestjs/common';
import { OtpModule } from '../otp/otp.module.js';
import { MailCheck } from './mail-check.js';
import { MailSender } from './mail-sender.js';
import { MailTransport } from './mail-transport.js';
import { MailQueue } from './mail.queue.js';

@Module({
  imports: [OtpModule],
  providers: [MailCheck, MailTransport, MailSender, MailQueue],
  exports: [MailQueue],
})
export class MailModule {}
