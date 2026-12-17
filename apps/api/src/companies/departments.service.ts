// Departments of the caller's company: listed with how many people belong to each, added, renamed and deleted.
// Names are unique within the company in either language (ignoring case). A department people still belong to is
// deleted only when the caller says so (unassign), and those people are then left without a department.
import { Injectable } from '@nestjs/common';
import type { DepartmentInput, DepartmentRow, DepartmentSummary } from '@hrflow/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { ApiException } from '../common/api-exception.js';
import { TenantPrismaService, type TenantTransaction } from '../tenancy/tenant-prisma.service.js';

interface StoredDepartment {
  id: string;
  nameAr: string;
  nameEn: string;
}

const toSummary = ({ id, nameAr, nameEn }: StoredDepartment): DepartmentSummary => ({
  id,
  name: { ar: nameAr, en: nameEn },
});

/** What is stored: an empty English name takes the Arabic one. */
const storedNames = (input: DepartmentInput) => ({
  nameAr: input.nameAr,
  nameEn: input.nameEn || input.nameAr,
});

@Injectable()
export class DepartmentsService {
  constructor(private readonly tenant: TenantPrismaService) {}

  async list(): Promise<DepartmentRow[]> {
    const rows = await this.tenant.db.department.findMany({
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true, nameAr: true, nameEn: true, _count: { select: { users: true } } },
    });
    return rows.map((row) => ({ ...toSummary(row), employees: row._count.users }));
  }

  async create(actor: AuthenticatedUser, input: DepartmentInput): Promise<DepartmentSummary> {
    const names = storedNames(input);
    return this.tenant.db.$transaction(async (tx) => {
      await this.assertNamesFree(tx, names);
      const created = await tx.department.create({
        // A code nobody types: the default departments have readable ones, added ones a random one.
        data: {
          companyId: actor.companyId,
          code: `d-${crypto.randomUUID().slice(0, 8)}`,
          ...names,
        },
      });
      await this.audit(tx, actor, created.id, 'department.created', { after: names });
      return toSummary(created);
    });
  }

  async rename(
    actor: AuthenticatedUser,
    id: string,
    input: DepartmentInput,
  ): Promise<DepartmentSummary> {
    const names = storedNames(input);
    return this.tenant.db.$transaction(async (tx) => {
      const before = await this.find(tx, id);
      await this.assertNamesFree(tx, names, id);
      const renamed = await tx.department.update({ where: { id }, data: names });
      const was = { nameAr: before.nameAr, nameEn: before.nameEn };
      await this.audit(tx, actor, id, 'department.renamed', { before: was, after: names });
      return toSummary(renamed);
    });
  }

  async remove(actor: AuthenticatedUser, id: string, unassign: boolean): Promise<void> {
    await this.tenant.db.$transaction(async (tx) => {
      const department = await this.find(tx, id);
      const members = await tx.user.count({ where: { departmentId: id } });
      if (members > 0 && !unassign) throw new ApiException('DEPARTMENT_IN_USE');
      await tx.user.updateMany({ where: { departmentId: id }, data: { departmentId: null } });
      await tx.department.delete({ where: { id } });
      await this.audit(tx, actor, id, 'department.deleted', {
        before: { nameAr: department.nameAr, nameEn: department.nameEn, employees: members },
      });
    });
  }

  private async find(tx: TenantTransaction, id: string): Promise<StoredDepartment> {
    const department = await tx.department.findFirst({
      where: { id },
      select: { id: true, nameAr: true, nameEn: true },
    });
    if (!department) throw new ApiException('NOT_FOUND');
    return department;
  }

  private async assertNamesFree(
    tx: TenantTransaction,
    { nameAr, nameEn }: { nameAr: string; nameEn: string },
    except?: string,
  ): Promise<void> {
    const same = (name: string) => ({ equals: name, mode: 'insensitive' as const });
    const clash = await tx.department.findFirst({
      where: {
        ...(except ? { id: { not: except } } : {}),
        OR: [nameAr, nameEn].flatMap((name) => [{ nameAr: same(name) }, { nameEn: same(name) }]),
      },
      select: { id: true },
    });
    if (clash) throw new ApiException('DEPARTMENT_NAME_TAKEN');
  }

  private async audit(
    tx: TenantTransaction,
    actor: AuthenticatedUser,
    entityId: string,
    action: string,
    change: { before?: object; after?: object },
  ): Promise<void> {
    await tx.auditLog.create({
      data: {
        companyId: actor.companyId,
        actorId: actor.id,
        entityId,
        entityType: 'department',
        action,
        ...change,
      },
    });
  }
}
