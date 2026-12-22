// /api/audit: the company's activity log and the people its actor filter offers (audit.view). Read only: nothing in
// the app edits or deletes an entry.
import { Controller, Get, Query } from '@nestjs/common';
import {
  auditQuerySchema,
  type AuditActors,
  type AuditPage,
  type AuditQuery,
} from '@hrflow/shared';
import { CurrentUser, type AuthenticatedUser } from '../auth/authenticated-user.js';
import { RequirePermissions } from '../authorization/authorization-policy.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { AuditService } from './audit.service.js';

@Controller('audit')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @RequirePermissions('audit.view')
  page(
    @CurrentUser() viewer: AuthenticatedUser,
    @Query(new ZodValidationPipe(auditQuerySchema)) query: AuditQuery,
  ): Promise<AuditPage> {
    return this.audit.page(viewer, query);
  }

  @Get('actors')
  @RequirePermissions('audit.view')
  actors(): Promise<AuditActors> {
    return this.audit.actors();
  }
}
