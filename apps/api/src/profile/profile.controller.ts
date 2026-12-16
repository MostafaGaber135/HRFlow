// /api/me: the caller's own profile, preferences, address and picture; /api/avatars: pictures of the caller's
// company. No permission key is needed: everyone has a profile, and nobody can name somebody else's here.
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Req,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  AVATAR_FIELD,
  AVATAR_MAX_BYTES,
  emailChangeSchema,
  employeeIdSchema,
  otpCheckSchema,
  preferencesInputSchema,
  profileInputSchema,
  type AvatarIndex,
  type EmailChangeInput,
  type OtpChallenge,
  type OtpCheckInput,
  type PreferencesInput,
  type Profile,
  type ProfileInput,
} from '@hrflow/shared';
import type { Request } from 'express';
import { CurrentUser, type AuthenticatedUser } from '../auth/authenticated-user.js';
import { AnyAuthenticated } from '../authorization/authorization-policy.js';
import { ApiException } from '../common/api-exception.js';
import { clientIpOf, localeOf } from '../common/request-details.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { AvatarService } from './avatar.service.js';
import { EmailChangeService } from './email-change.service.js';
import { ProfileService } from './profile.service.js';

const AvatarInterceptor = FileInterceptor(AVATAR_FIELD, {
  limits: { files: 1, fileSize: AVATAR_MAX_BYTES, fields: 0, parts: 1 },
});

@Controller()
@AnyAuthenticated()
export class ProfileController {
  constructor(
    private readonly profiles: ProfileService,
    private readonly emails: EmailChangeService,
    private readonly avatars: AvatarService,
  ) {}

  @Get('me')
  read(@CurrentUser() user: AuthenticatedUser): Promise<Profile> {
    return this.profiles.read(user);
  }

  @Patch('me')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(profileInputSchema)) input: ProfileInput,
  ): Promise<Profile> {
    return this.profiles.update(user, input);
  }

  @Patch('me/preferences')
  @HttpCode(HttpStatus.NO_CONTENT)
  savePreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(preferencesInputSchema)) input: PreferencesInput,
  ): Promise<void> {
    return this.profiles.savePreferences(user, input);
  }

  @Post('me/email')
  @HttpCode(HttpStatus.ACCEPTED)
  requestEmailChange(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(emailChangeSchema)) input: EmailChangeInput,
    @Req() request: Request,
  ): Promise<OtpChallenge> {
    return this.emails.request(user, input, localeOf(request, input.locale), clientIpOf(request));
  }

  @Post('me/email/verify')
  @HttpCode(HttpStatus.NO_CONTENT)
  confirmEmailChange(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(otpCheckSchema)) input: OtpCheckInput,
    @Req() request: Request,
  ): Promise<void> {
    return this.emails.confirm(user, input, clientIpOf(request));
  }

  @Post('me/avatar')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseInterceptors(AvatarInterceptor)
  async saveAvatar(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: { buffer: Buffer } | undefined,
  ): Promise<void> {
    if (!file) throw new ApiException('AVATAR_INVALID');
    await this.avatars.save(user, file.buffer);
  }

  @Delete('me/avatar')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeAvatar(@CurrentUser() user: AuthenticatedUser): Promise<void> {
    return this.avatars.remove(user);
  }

  @Get('avatars')
  avatarIndex(): Promise<AvatarIndex> {
    return this.avatars.index();
  }

  @Get('avatars/:userId')
  @Header('Cache-Control', 'private, no-store')
  async avatar(
    @Param('userId', new ZodValidationPipe(employeeIdSchema)) userId: string,
  ): Promise<StreamableFile> {
    return new StreamableFile(await this.avatars.open(userId), { type: 'image/webp' });
  }
}
