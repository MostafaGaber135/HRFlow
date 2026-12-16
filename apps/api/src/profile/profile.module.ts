// Profile page: own details, preferences, e-mail address and picture.
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { MailModule } from '../mail/mail.module.js';
import { OtpModule } from '../otp/otp.module.js';
import { AvatarService } from './avatar.service.js';
import { EmailChangeService } from './email-change.service.js';
import { ProfileController } from './profile.controller.js';
import { ProfileService } from './profile.service.js';

@Module({
  imports: [AuthModule, MailModule, OtpModule],
  controllers: [ProfileController],
  providers: [ProfileService, EmailChangeService, AvatarService],
})
export class ProfileModule {}
