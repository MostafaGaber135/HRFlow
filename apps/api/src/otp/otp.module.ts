// One-time codes, shared by sign-up, sign-in, password reset and e-mail change.
import { Module } from '@nestjs/common';
import { OtpService } from './otp.service.js';

@Module({ providers: [OtpService], exports: [OtpService] })
export class OtpModule {}
