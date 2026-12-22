// The activity log, newest first, one page at a time. Only listed actions are read (AUDIT_ACTIONS), days are the
// company's own, and an entry carries the names of the changed details, never what they were or became.
import { Injectable } from '@nestjs/common';
import {
  AUDIT_ACTIONS,
  AUDIT_ACTIONS_BY_ENTITY,
  AUDIT_PAGE_SIZE,
  SYSTEM_ACTOR,
  addDays,
  auditEntityOf,
  zonedTimeToUtc,
  type AuditAction,
  type AuditActors,
  type AuditPage,
  type AuditQuery,
} from '@hrflow/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import type { Prisma } from '../generated/prisma/client.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import { TenantPrismaService } from '../tenancy/tenant-prisma.service.js';
import { changedFields } from './audit-changes.js';
import { findSubjects } from './audit-subjects.js';

const PERSON = { id: true, nameAr: true, nameEn: true } as const;
const toPerson = (row: { id: string; nameAr: string; nameEn: string }) => ({
  id: row.id,
  name: { ar: row.nameAr, en: row.nameEn },
});

function wantedActions({ entity, action }: AuditQuery): AuditAction[] {
  const listed: readonly AuditAction[] = entity ? AUDIT_ACTIONS_BY_ENTITY[entity] : AUDIT_ACTIONS;
  return listed.filter((candidate) => !action || candidate === action);
}

@Injectable()
export class AuditService {
  constructor(private readonly tenant: TenantPrismaService) {}

  async page(viewer: AuthenticatedUser, query: AuditQuery): Promise<AuditPage> {
    const { db } = this.tenant;
    const where = await this.whereOf(query);
    const [total, rows] = await Promise.all([
      db.auditLog.count({ where }),
      db.auditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * AUDIT_PAGE_SIZE,
        take: AUDIT_PAGE_SIZE,
        include: { actor: { select: PERSON } },
      }),
    ]);
    const subjectOf = await findSubjects(db, rows);
    const seesSensitive = viewer.permissions.has('pp.sens');
    const items = rows.map((row) => ({
      id: row.id,
      at: row.createdAt.toISOString(),
      actor: row.actor && toPerson(row.actor),
      entity: auditEntityOf(row.action as AuditAction),
      action: row.action as AuditAction,
      subject: subjectOf(row),
      changed: changedFields(row, seesSensitive),
    }));
    return { items, total, page: query.page, pageSize: AUDIT_PAGE_SIZE };
  }

  async actors(): Promise<AuditActors> {
    const people = await this.tenant.db.user.findMany({
      select: PERSON,
      orderBy: [{ nameEn: 'asc' }, { id: 'asc' }],
    });
    return people.map(toPerson);
  }

  private async whereOf(query: AuditQuery): Promise<Prisma.AuditLogWhereInput> {
    const { actor, from, to } = query;
    return {
      action: { in: wantedActions(query) },
      ...(actor ? { actorId: actor === SYSTEM_ACTOR ? null : actor } : {}),
      ...(from || to ? { createdAt: await this.instants(from, to) } : {}),
    };
  }

  /** From the first moment of `from` to the last of `to`, on the company's clock. */
  private async instants(from?: string, to?: string): Promise<Prisma.DateTimeFilter> {
    const { timeZone } = await this.tenant.db.company.findFirstOrThrow({
      where: { id: requireCompanyId() },
      select: { timeZone: true },
    });
    return {
      ...(from ? { gte: zonedTimeToUtc(from, '00:00', timeZone) } : {}),
      ...(to ? { lt: zonedTimeToUtc(addDays(to, 1), '00:00', timeZone) } : {}),
    };
  }
}
