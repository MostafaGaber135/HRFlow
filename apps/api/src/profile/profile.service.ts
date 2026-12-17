// What people see and change about themselves. Department, role, manager, job title and hire date are shown only:
// the admin manages them on the employees screen.
import { Injectable } from '@nestjs/common';
import {
  formatEmployeeNumber,
  readNotificationPreferences,
  type PreferencesInput,
  type Profile,
  type ProfileInput,
} from '@hrflow/shared';
import type { AuthenticatedUser } from '../auth/authenticated-user.js';
import { requireCompanyId } from '../tenancy/request-context.js';
import { TenantPrismaService } from '../tenancy/tenant-prisma.service.js';

const NAMES = { select: { nameAr: true, nameEn: true } } as const;
const ISO_DATE_LENGTH = 10;

interface Names {
  nameAr: string;
  nameEn: string;
}
const both = ({ nameAr, nameEn }: Names) => ({ ar: nameAr, en: nameEn });

@Injectable()
export class ProfileService {
  constructor(private readonly tenant: TenantPrismaService) {}

  async read({ id }: AuthenticatedUser): Promise<Profile> {
    const user = await this.tenant.db.user.findFirstOrThrow({
      where: { id },
      include: { department: NAMES, role: NAMES, manager: NAMES },
    });
    return {
      id,
      email: user.email,
      name: both(user),
      phone: user.phone,
      locale: user.locale,
      hasAvatar: user.avatarKey !== null,
      notifications: readNotificationPreferences(user.notificationPreferences),
      employment: {
        employeeNumber: formatEmployeeNumber(user.employeeNumber),
        jobTitle: user.jobTitle,
        role: both(user.role),
        department: user.department && both(user.department),
        manager: user.manager && both(user.manager),
        joinedOn: user.joinedOn.toISOString().slice(0, ISO_DATE_LENGTH),
      },
    };
  }

  async update(actor: AuthenticatedUser, input: ProfileInput): Promise<Profile> {
    const before = await this.read(actor);
    const data = {
      nameAr: input.nameAr,
      nameEn: input.nameEn || input.nameAr,
      phone: input.phone || null,
    };
    await this.tenant.db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: actor.id }, data });
      await tx.auditLog.create({
        data: {
          ...{ companyId: requireCompanyId(), actorId: actor.id, entityId: actor.id },
          action: 'account.profile_updated',
          entityType: 'account',
          before: { name: before.name, phone: before.phone },
          after: { name: both(data), phone: data.phone },
        },
      });
    });
    return this.read(actor);
  }

  async savePreferences({ id }: AuthenticatedUser, input: PreferencesInput): Promise<void> {
    await this.tenant.db.user.update({
      where: { id },
      data: {
        ...(input.locale ? { locale: input.locale } : {}),
        ...(input.notifications ? { notificationPreferences: input.notifications } : {}),
      },
    });
  }
}
