// /api/leave/requests: your own requests (lv.req), and one request's detail, comments and attachment for anyone
// who may see it. Those last routes are open to every signed-in user because the service filters by the caller.
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Req,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import {
  leaveCommentSchema,
  leaveDraftInputSchema,
  leaveListQuerySchema,
  leaveRequestIdSchema,
  leaveRequestInputSchema,
  type LeaveCommentInput,
  type LeaveDraftInput,
  type LeaveFormOptions,
  type LeaveListQuery,
  type LeaveRequestDetail,
  type LeaveRequestInput,
  type LeaveRequestList,
} from '@hrflow/shared';
import type { Request } from 'express';
import { CurrentUser, type AuthenticatedUser } from '../auth/authenticated-user.js';
import { AnyAuthenticated, RequirePermissions } from '../authorization/authorization-policy.js';
import { ApiException } from '../common/api-exception.js';
import { localeOf } from '../common/request-details.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { DEMO_TEXT } from '../demo/demo-text.js';
import { AllowedInDemo } from '../demo/demo-write.guard.js';
import { isDemoRequest } from '../tenancy/request-context.js';
import { RateLimiter } from '../security/rate-limiter.js';
import type { UploadedAttachment } from './attachment-file.js';
import { LeaveAttachmentInterceptor } from './attachment-upload.js';
import { LeaveRequestsService } from './leave-requests.service.js';
import { LeaveSubmissionService } from './leave-submission.service.js';
import { LeaveWithdrawalService } from './leave-withdrawal.service.js';

const idPipe = new ZodValidationPipe(leaveRequestIdSchema);
/** Uploads are the API's heaviest request; nobody files this many in an hour. */
const CREATE_RULE = { limit: 30, windowSeconds: 3600 };
/** RFC 5987 also wants these escaped; encodeURIComponent leaves them. */
const UNESCAPED_IN_HEADER = /['()*]/g;
const HEXADECIMAL = 16;

/** Always a download, never shown inside our origin; the name travels percent-encoded. */
function contentDisposition(name: string): string {
  const encoded = encodeURIComponent(name).replace(
    UNESCAPED_IN_HEADER,
    (character) => `%${character.charCodeAt(0).toString(HEXADECIMAL).toUpperCase()}`,
  );
  return `attachment; filename="attachment"; filename*=UTF-8''${encoded}`;
}

/** A demo visitor's request: no draft and no file, and the visitor's words are replaced (strangers would read them). */
function inDemo(input: LeaveRequestInput, file: UploadedAttachment | undefined): LeaveRequestInput {
  if (file || input.intent === 'draft') throw new ApiException('DEMO_READ_ONLY');
  return { ...input, reason: DEMO_TEXT.ar };
}

@Controller('leave/requests')
export class LeaveRequestsController {
  constructor(
    private readonly requests: LeaveRequestsService,
    private readonly submissions: LeaveSubmissionService,
    private readonly withdrawals: LeaveWithdrawalService,
    private readonly limiter: RateLimiter,
  ) {}

  @Get()
  @RequirePermissions('lv.req')
  list(
    @CurrentUser() actor: AuthenticatedUser,
    @Query(new ZodValidationPipe(leaveListQuerySchema)) query: LeaveListQuery,
  ): Promise<LeaveRequestList> {
    return this.requests.list(actor, query);
  }

  @Get('form-options')
  @RequirePermissions('lv.req')
  formOptions(@CurrentUser() actor: AuthenticatedUser): Promise<LeaveFormOptions> {
    return this.requests.formOptions(actor);
  }

  @AllowedInDemo()
  @Post()
  @RequirePermissions('lv.req')
  @UseInterceptors(LeaveAttachmentInterceptor)
  async create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(leaveRequestInputSchema)) input: LeaveRequestInput,
    @UploadedFile() file: UploadedAttachment | undefined,
  ): Promise<LeaveRequestDetail> {
    await this.limitUploads(actor);
    const id = isDemoRequest()
      ? await this.submissions.create(actor, inDemo(input, file), undefined)
      : await this.submissions.create(actor, input, file);
    return this.requests.detail(actor, id);
  }

  @Get(':id')
  @AnyAuthenticated()
  detail(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', idPipe) id: string,
  ): Promise<LeaveRequestDetail> {
    return this.requests.detail(actor, id);
  }

  /** The owner's draft only; anything else is not found or already sent. */
  @Put(':id')
  @RequirePermissions('lv.req')
  @UseInterceptors(LeaveAttachmentInterceptor)
  async edit(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(leaveDraftInputSchema)) input: LeaveDraftInput,
    @UploadedFile() file: UploadedAttachment | undefined,
  ): Promise<LeaveRequestDetail> {
    await this.limitUploads(actor);
    await this.submissions.updateDraft(actor, id, input, file);
    return this.requests.detail(actor, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermissions('lv.req')
  async discard(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', idPipe) id: string,
  ): Promise<void> {
    await this.withdrawals.discard(actor, id);
  }

  @Post(':id/withdraw')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('lv.req')
  async withdraw(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', idPipe) id: string,
  ): Promise<LeaveRequestDetail> {
    await this.withdrawals.withdraw(actor, id);
    return this.requests.detail(actor, id);
  }

  @AllowedInDemo()
  @Post(':id/submit')
  @HttpCode(HttpStatus.OK)
  @RequirePermissions('lv.req')
  async submit(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', idPipe) id: string,
  ): Promise<LeaveRequestDetail> {
    await this.submissions.submitDraft(actor, id);
    return this.requests.detail(actor, id);
  }

  @Post(':id/comments')
  @AnyAuthenticated()
  async comment(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', idPipe) id: string,
    @Body(new ZodValidationPipe(leaveCommentSchema)) input: LeaveCommentInput,
  ): Promise<LeaveRequestDetail> {
    await this.requests.comment(actor, id, input);
    return this.requests.detail(actor, id);
  }

  /** Its author or an admin; never the reason of a rejection. */
  @Delete(':id/comments/:commentId')
  @HttpCode(HttpStatus.OK)
  @AnyAuthenticated()
  async deleteComment(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', idPipe) id: string,
    @Param('commentId', idPipe) commentId: string,
  ): Promise<LeaveRequestDetail> {
    await this.requests.deleteComment(actor, id, commentId);
    return this.requests.detail(actor, id);
  }

  @Get(':id/attachment')
  @AnyAuthenticated()
  @Header('Cache-Control', 'private, no-store')
  async attachment(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('id', idPipe) id: string,
    @Req() request: Request,
  ): Promise<StreamableFile> {
    const { name, mimeType, stream } = await this.requests.attachment(
      actor,
      id,
      localeOf(request, undefined),
    );
    return new StreamableFile(stream, { type: mimeType, disposition: contentDisposition(name) });
  }

  private async limitUploads(actor: AuthenticatedUser): Promise<void> {
    const rate = await this.limiter.hit(`leave-create:${actor.id}`, CREATE_RULE);
    if (!rate.allowed) throw new ApiException('RATE_LIMITED', undefined, rate.retryAfterSeconds);
  }
}
