// /api/departments: adding a department, for whoever manages the company (co.set). The employee drawer offers it when
// the company has no department yet. Listing them belongs to the employees' form options.
import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import {
  departmentInputSchema,
  type DepartmentInput,
  type DepartmentSummary,
} from '@hrflow/shared';
import { CurrentUser, type AuthenticatedUser } from '../auth/authenticated-user.js';
import { RequirePermissions } from '../authorization/authorization-policy.js';
import { ZodValidationPipe } from '../common/zod-validation.pipe.js';
import { TenantPrismaService } from '../tenancy/tenant-prisma.service.js';

@Controller('departments')
@RequirePermissions('co.set')
export class DepartmentsController {
  constructor(private readonly tenant: TenantPrismaService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @CurrentUser() actor: AuthenticatedUser,
    @Body(new ZodValidationPipe(departmentInputSchema)) input: DepartmentInput,
  ): Promise<DepartmentSummary> {
    const nameEn = input.nameEn || input.nameAr;
    const { companyId } = actor;
    const department = await this.tenant.db.$transaction(async (tx) => {
      const created = await tx.department.create({
        // A code nobody types: the default departments have readable ones, added ones a random one.
        data: {
          companyId,
          code: `d-${crypto.randomUUID().slice(0, 8)}`,
          nameAr: input.nameAr,
          nameEn,
        },
      });
      await tx.auditLog.create({
        data: {
          ...{ companyId, actorId: actor.id, entityId: created.id },
          action: 'department.created',
          entityType: 'department',
          after: { nameAr: input.nameAr, nameEn },
        },
      });
      return created;
    });
    return { id: department.id, name: { ar: department.nameAr, en: department.nameEn } };
  }
}
