// Roles & permissions feature: the matrix screen's API (GET /api/roles, PUT /api/roles/permissions).
// Uses the tenant client from TenancyModule; authorization comes from the global PermissionsGuard.
import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module.js';
import { RolesController } from './roles.controller.js';
import { RolesService } from './roles.service.js';

@Module({ imports: [MailModule], controllers: [RolesController], providers: [RolesService] })
export class RolesModule {}
