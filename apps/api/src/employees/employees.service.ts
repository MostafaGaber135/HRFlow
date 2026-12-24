// Employees of the caller's company: list with filters, add, edit and (de)activate. Every query goes through
// the tenant client, ids from the request are checked against the company, and each change is audited.
import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  EMPLOYEE_PAGE_SIZE,
  isoDateInTimeZone,
  roleKeySchema,
  type EmployeeFormOptions,
  type EmployeeInput,
  type EmployeeList,
  type EmployeeListQuery,
  type EmployeeStatus,
  type EmployeeRow,
  type Locale,
} from '@hrflow/shared';
import { asDbDate } from '../attendance/day-status.js';
import { AUTH_RATE_RULES, throttleKeys } from '../auth/auth-throttle.js';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { knownPermissions } from '../auth/known-permissions.js';
import { PasswordHasher } from '../auth/password-hasher.js';
import { peopleWhere, scopeOf } from '../authorization/people-scope.js';
import { departmentWhere } from '../common/department-filter.js';
import { ApiException } from '../common/api-exception.js';
import { isMissingRecord, isUniqueViolation } from '../common/prisma-errors.js';
import { Clock } from '../common/clock.js';
import type { Prisma } from '../generated/prisma/client.js';
import { withLeaveRouting } from '../leave/leave-routing.js';
import { MailQueue } from '../mail/mail.queue.js';
import { notifyAboutJoiners } from '../notifications/joined-notice.js';
import { RateLimiter } from '../security/rate-limiter.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import { TenantPrismaService, type TenantTransaction } from '../tenancy/tenant-prisma.service.js';
import { assertCanManageRole } from './employee-access.js';
import { assertOwnerKept } from './company-owner.js';
import { auditEmployee } from './employee-audit.js';
import { EmployeeInvites } from './employee-invites.js';
import {
  EMPLOYEE_ROW_SELECT,
  toEmployeeRow,
  withoutContact,
  type ManagedEmployee,
} from './employee-mapper.js';
import { assertLineManager } from './line-manager.js';
import { ForeignAddressService, Rehearsed, rehearsalAddress } from './foreign-address.service.js';

/** New accounts get an unguessable password nobody knows; the person chooses their own from the invite. */
const UNUSABLE_PASSWORD_BYTES = 32;

/** Addresses are searched only for those who may see them. */
function searchFilter(q: string | undefined, seesContact: boolean): Prisma.UserWhereInput {
  if (!q) return {};
  return {
    OR: [
      { nameAr: { contains: q } },
      { nameEn: { contains: q, mode: 'insensitive' } },
      ...(seesContact ? [{ email: { contains: q.toLowerCase() } }] : []),
    ],
  };
}

/** "invited" is an active account that has not chosen a password yet. */
const STATUS_FILTER: Record<EmployeeStatus, Prisma.UserWhereInput> = {
  active: { status: 'active', awaitingPassword: false },
  invited: { status: 'active', awaitingPassword: true },
  inactive: { status: 'inactive' },
};

function listFilter(query: EmployeeListQuery, seesContact: boolean): Prisma.UserWhereInput {
  return {
    ...searchFilter(query.q, seesContact),
    ...departmentWhere(query.departmentId),
    ...(query.role ? { role: { key: query.role } } : {}),
    ...(query.status ? STATUS_FILTER[query.status] : {}),
  };
}

function storedFields(input: EmployeeInput) {
  return {
    nameAr: input.nameAr,
    nameEn: input.nameEn || input.nameAr,
    email: input.email,
    phone: input.phone || null,
    ...(input.jobTitle === undefined ? {} : { jobTitle: input.jobTitle || null }),
    departmentId: input.departmentId,
    ...(input.managerId === undefined ? {} : { managerId: input.managerId }),
    roleId: input.roleId,
    joinedOn: new Date(`${input.joinedOn}T00:00:00Z`),
    status: input.active ? ('active' as const) : ('inactive' as const),
  };
}

/** What the audit log keeps about an employee: never the password hash. */
function auditView(row: ManagedEmployee) {
  return {
    name: row.name,
    email: row.email,
    phone: row.phone,
    jobTitle: row.jobTitle,
    departmentId: row.department?.id ?? null,
    managerId: row.manager?.id ?? null,
    roleKey: row.role.key,
    status: row.status,
    joinedOn: row.joinedOn,
  };
}

@Injectable()
export class EmployeesService {
  constructor(
    private readonly tenant: TenantPrismaService,
    private readonly hasher: PasswordHasher,
    private readonly clock: Clock,
    private readonly mails: MailQueue,
    private readonly limiter: RateLimiter,
    private readonly invites: EmployeeInvites,
    private readonly addresses: ForeignAddressService,
  ) {}

  async list(query: EmployeeListQuery, viewer: AuthenticatedUser): Promise<EmployeeList> {
    const scope = peopleWhere(viewer, 'employees');
    const seesContact = scopeOf(viewer, 'employees') === 'company';
    const where = { ...listFilter(query, seesContact), ...scope };
    const [users, total, companyTotal, owned] = await Promise.all([
      this.tenant.db.user.findMany({
        where,
        select: EMPLOYEE_ROW_SELECT,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: EMPLOYEE_PAGE_SIZE,
      }),
      this.tenant.db.user.count({ where }),
      this.tenant.db.user.count({ where: scope }),
      this.tenant.db.user.count({ where: { id: viewer.id, isOwner: true } }),
    ]);
    const rows = users.map(toEmployeeRow);
    return {
      items: seesContact ? rows : rows.map(withoutContact),
      total,
      companyTotal,
      viewerIsOwner: owned > 0,
    };
  }

  async formOptions(viewer: AuthenticatedUser): Promise<EmployeeFormOptions> {
    const [departments, roles, managers] = await Promise.all([
      this.tenant.db.department.findMany({ orderBy: { createdAt: 'asc' } }),
      this.tenant.db.role.findMany({ orderBy: { createdAt: 'asc' } }),
      viewer.permissions.has('pp.edit')
        ? this.tenant.db.user.findMany({
            where: { status: 'active', awaitingPassword: false },
            select: { id: true, nameAr: true, nameEn: true },
            orderBy: [{ nameAr: 'asc' }, { id: 'asc' }],
          })
        : [],
    ]);
    return {
      departments: departments.map((department) => ({
        id: department.id,
        name: { ar: department.nameAr, en: department.nameEn },
      })),
      roles: roles.flatMap((role) => {
        const key = roleKeySchema.safeParse(role.key);
        return key.success
          ? [{ id: role.id, key: key.data, name: { ar: role.nameAr, en: role.nameEn } }]
          : [];
      }),
      managers: managers.map(({ id, nameAr, nameEn }) => ({
        id,
        name: { ar: nameAr, en: nameEn },
      })),
    };
  }

  /** An address of another company's person gets the same answer, but nobody is added (BUG-F2, docs/SECURITY.md). */
  async create(
    input: EmployeeInput,
    actor: AuthenticatedUser,
    clientIp: string,
  ): Promise<ManagedEmployee> {
    await this.assertReferences(input, actor);
    await this.addresses.countInvite(actor, clientIp);
    const passwordHash = await this.hasher.hash(
      randomBytes(UNUSABLE_PASSWORD_BYTES).toString('base64url'),
    );
    try {
      const row = await this.tenant.db.$transaction((tx) =>
        this.insert(tx, input, passwordHash, actor),
      );
      await this.mails.addQuietly([{ kind: 'account', type: 'invite', userId: row.id }]);
      return row;
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      const holder = await this.addresses.holderElsewhere(actor, input.email);
      if (!holder) throw new ApiException('EMAIL_TAKEN');
      const row = await this.rehearse((tx) =>
        this.insert(tx, { ...input, email: rehearsalAddress() }, passwordHash, actor),
      );
      await this.addresses.report(actor, holder, input.email);
      return { ...row, email: input.email };
    }
  }

  private async insert(
    tx: TenantTransaction,
    input: EmployeeInput,
    passwordHash: string,
    actor: AuthenticatedUser,
  ): Promise<ManagedEmployee> {
    if (input.managerId) await assertLineManager(tx, input.managerId);
    const created = await tx.user.create({
      data: {
        ...{ companyId: requireCompanyId(), passwordHash, awaitingPassword: true },
        inviteExpiresAt: this.invites.expiry(),
        ...storedFields(input),
        locale: input.locale ?? (await this.languageOf(tx, actor.id)),
      },
      select: EMPLOYEE_ROW_SELECT,
    });
    const row = toEmployeeRow(created);
    await this.audit(tx, actor, 'employee.created', row.id, null, auditView(row));
    await notifyAboutJoiners(tx, actor.id, this.clock.now());
    return row;
  }

  /** Does the same work as the real thing and undoes it, so the answer has the same shape and takes as long. */
  private async rehearse(
    work: (tx: TenantTransaction) => Promise<ManagedEmployee>,
  ): Promise<ManagedEmployee> {
    try {
      return await this.tenant.db.$transaction(async (tx) => {
        throw new Rehearsed(await work(tx));
      });
    } catch (error) {
      if (error instanceof Rehearsed) return error.result as ManagedEmployee;
      throw error;
    }
  }

  async update(
    id: string,
    input: EmployeeInput,
    actor: AuthenticatedUser,
    clientIp: string,
  ): Promise<ManagedEmployee> {
    const before = await this.manageable(id, actor);
    const changesOwnAccess =
      before.role.id !== input.roleId || (before.status !== 'inactive') !== input.active;
    if (id === actor.id && changesOwnAccess) throw new ApiException('CANNOT_CHANGE_SELF');
    if (id === actor.id && before.email !== input.email) throw new ApiException('OWN_EMAIL_LOCKED');
    assertOwnerKept(before, input, actor);
    await this.assertReferences(input, actor);
    if (before.email !== input.email) await this.addresses.countInvite(actor, clientIp);
    try {
      return await this.save(before, input, actor);
    } catch (error) {
      if (isMissingRecord(error)) throw new ApiException('OWNER_PROTECTED');
      if (!isUniqueViolation(error)) throw error;
      const holder = await this.addresses.holderElsewhere(actor, input.email);
      if (!holder) throw new ApiException('EMAIL_TAKEN');
      // As when adding: the rest is saved, the address stays, and the answer does not say so.
      const row = await this.save(before, { ...input, email: before.email }, actor);
      await this.addresses.report(actor, holder, input.email);
      return { ...row, email: input.email };
    }
  }

  private async save(
    before: ManagedEmployee,
    input: EmployeeInput,
    actor: AuthenticatedUser,
  ): Promise<ManagedEmployee> {
    const { id } = before;
    const mailChanged = before.email !== input.email;
    const { result: row, mails } = await this.changePeople(async (tx) => {
      // A manager who has left since stays until somebody chooses another one.
      if (input.managerId && input.managerId !== before.manager?.id)
        await assertLineManager(tx, input.managerId, id);
      const updated = await tx.user.update({
        // Somebody who became the owner since the check in update() no longer matches.
        where: { id, isOwner: before.isOwner },
        data: { ...storedFields(input), ...(await this.leaving(tx, before, input.active)) },
        select: EMPLOYEE_ROW_SELECT,
      });
      const row = toEmployeeRow(updated);
      if (!input.active) await this.revokeSessions(tx, id);
      // A code confirmed with the old address must not open the account any more.
      if (mailChanged) await tx.passwordToken.deleteMany({ where: { userId: id, usedAt: null } });
      await this.audit(tx, actor, 'employee.updated', id, auditView(before), auditView(row));
      return row;
    });
    await this.mails.addQuietly(mails);
    if (mailChanged || before.status === 'inactive') await this.invites.startIfWaiting(id);
    if (before.role.id !== row.role.id) await this.tellAboutRole(id, before.role.id, row.role.id);
    return row;
  }

  /** Payroll pays up to the last working day: today, unless an earlier one was set. Coming back clears it. */
  private async leaving(
    tx: TenantTransaction,
    { id, status }: Pick<EmployeeRow, 'id' | 'status'>,
    active: boolean,
  ): Promise<{ leftOn?: Date | null }> {
    if ((status !== 'inactive') === active) return {};
    if (active) return { leftOn: null };
    const [person, company] = await Promise.all([
      tx.user.findFirstOrThrow({ where: { id }, select: { leftOn: true } }),
      tx.company.findFirstOrThrow({ select: { timeZone: true } }),
    ]);
    const today = asDbDate(isoDateInTimeZone(this.clock.now(), company.timeZone));
    return { leftOn: person.leftOn && person.leftOn < today ? person.leftOn : today };
  }

  /** A new line manager, role or status can move pending leave requests to somebody else. */
  private changePeople<Result>(change: (tx: TenantTransaction) => Promise<Result>) {
    return this.tenant.db.$transaction((tx) =>
      withLeaveRouting(tx, this.clock.now(), () => change(tx)),
    );
  }

  /** A security notice to the person. Being deactivated or activated sends none, on purpose (docs/EMAIL.md). */
  private async tellAboutRole(userId: string, formerRoleId: string, roleId: string): Promise<void> {
    const at = this.clock.now().toISOString();
    await this.mails.addQuietly([
      { kind: 'account', type: 'roleChanged', userId, formerRoleId, roleId, at },
    ]);
  }

  async setActive(id: string, active: boolean, actor: AuthenticatedUser): Promise<ManagedEmployee> {
    if (id === actor.id) throw new ApiException('CANNOT_CHANGE_SELF');
    const before = await this.manageable(id, actor);
    assertOwnerKept(before, { active }, actor);
    try {
      const { result: row, mails } = await this.changePeople((tx) =>
        this.storeActive(tx, before, active, actor),
      );
      await this.mails.addQuietly(mails);
      if (active) await this.invites.startIfWaiting(id);
      return row;
    } catch (error) {
      if (isMissingRecord(error)) throw new ApiException('OWNER_PROTECTED');
      throw error;
    }
  }

  private async storeActive(
    tx: TenantTransaction,
    { id, status, isOwner }: EmployeeRow,
    active: boolean,
    actor: AuthenticatedUser,
  ): Promise<ManagedEmployee> {
    const updated = await tx.user.update({
      where: { id, isOwner },
      data: {
        status: active ? 'active' : 'inactive',
        ...(await this.leaving(tx, { id, status }, active)),
      },
      select: EMPLOYEE_ROW_SELECT,
    });
    if (!active) await this.revokeSessions(tx, id);
    const action = active ? 'employee.activated' : 'employee.deactivated';
    await this.audit(tx, actor, action, id, { status }, { status: updated.status });
    return toEmployeeRow(updated);
  }

  /**
   * "Reset password" in the employee's menu: the person confirms a code and chooses; the admin sees neither.
   * Someone still invited gets a new invite instead.
   */
  async sendPasswordLink(id: string, actor: AuthenticatedUser, clientIp: string): Promise<void> {
    const employee = await this.manageable(id, actor);
    if (employee.status === 'invited') return this.resend(employee, actor, clientIp);
    if (employee.status !== 'active') throw new ApiException('NOT_FOUND');
    const sent = await this.limiter.hit(
      throttleKeys.adminLink(id),
      AUTH_RATE_RULES.adminLinksPerUser,
    );
    if (!sent.allowed) throw new ApiException('RATE_LIMITED', undefined, sent.retryAfterSeconds);
    await this.mails.add({ kind: 'account', type: 'resetRequested', userId: id });
    await this.tenant.db.$transaction((tx) =>
      this.audit(tx, actor, 'employee.reset_requested', id, null, { email: employee.email }),
    );
  }

  async resendInvite(id: string, actor: AuthenticatedUser, clientIp: string): Promise<void> {
    await this.resend(await this.manageable(id, actor), actor, clientIp);
  }

  private async resend(employee: ManagedEmployee, actor: AuthenticatedUser, clientIp: string) {
    await this.addresses.countInvite(actor, clientIp);
    await this.invites.resend(employee, actor);
  }

  async cancelInvite(id: string, actor: AuthenticatedUser): Promise<void> {
    await this.invites.cancel(await this.manageable(id, actor), actor);
  }

  /** The invite's language when the form names none: the admin's own. */
  private async languageOf(tx: TenantTransaction, adminId: string): Promise<Locale | null> {
    const admin = await tx.user.findFirstOrThrow({
      where: { id: adminId },
      select: { locale: true },
    });
    return admin.locale;
  }

  /** The employee, if they belong to the caller's company and the caller may manage their role. */
  private async manageable(id: string, actor: AuthenticatedUser): Promise<ManagedEmployee> {
    const user = await this.tenant.db.user.findFirst({
      where: { id },
      select: EMPLOYEE_ROW_SELECT,
    });
    if (!user) throw new ApiException('NOT_FOUND');
    await this.assertCanManageRoleId(user.role.id, actor);
    return toEmployeeRow(user);
  }

  /** A department, if any, and the role must be this company's, and the role one the actor may hand out. */
  private async assertReferences(input: EmployeeInput, actor: AuthenticatedUser): Promise<void> {
    if (input.departmentId !== null) {
      const department = await this.tenant.db.department.findFirst({
        where: { id: input.departmentId },
      });
      if (!department) throw new ApiException('VALIDATION_FAILED', { departmentId: 'invalid' });
    }
    await this.assertCanManageRoleId(input.roleId, actor);
  }

  private async assertCanManageRoleId(roleId: string, actor: AuthenticatedUser): Promise<void> {
    const role = await this.tenant.db.role.findFirst({
      where: { id: roleId },
      select: { permissions: { select: { permissionKey: true } } },
    });
    if (!role) throw new ApiException('VALIDATION_FAILED', { roleId: 'invalid' });
    assertCanManageRole(
      actor.permissions,
      knownPermissions(role.permissions.map((grant) => grant.permissionKey)),
    );
  }

  /** A deactivated person is signed out everywhere: their refresh tokens stop working at once. */
  private async revokeSessions(tx: TenantTransaction, userId: string): Promise<void> {
    await tx.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async audit(
    tx: TenantTransaction,
    actor: AuthenticatedUser,
    action: string,
    entityId: string,
    before: Prisma.InputJsonValue | null,
    after: Prisma.InputJsonValue,
  ): Promise<void> {
    await auditEmployee(tx, { actorId: actor.id, action, entityId, before, after });
  }
}
