// Builds the SessionUser the web needs after sign-in, refresh and on /auth/me: names, role, permissions, company.
// Permission keys come from the role's grants in the database, so a matrix change applies on the next refresh.
import { Injectable } from '@nestjs/common';
import type { SessionUser } from '@hrflow/shared';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../database/prisma.service.js';
import { DemoPolicy } from '../demo/demo-policy.js';
import { knownPermissions } from './known-permissions.js';

@Injectable()
export class SessionUserReader {
  constructor(
    private readonly prisma: PrismaService,
    private readonly demo: DemoPolicy,
  ) {}

  async read(userId: string, companyId: string): Promise<SessionUser> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, companyId, status: 'active' },
      include: {
        company: true,
        role: { include: { permissions: { select: { permissionKey: true } } } },
      },
    });
    if (!user) throw new ApiException('SESSION_EXPIRED');
    return {
      id: user.id,
      email: user.email,
      name: { ar: user.nameAr, en: user.nameEn },
      role: { key: user.role.key, name: { ar: user.role.nameAr, en: user.role.nameEn } },
      permissions: [...knownPermissions(user.role.permissions.map((grant) => grant.permissionKey))],
      company: { id: user.company.id, name: { ar: user.company.nameAr, en: user.company.nameEn } },
      locale: user.locale,
      ...((await this.demo.isDemoCompany(companyId)) ? { demo: true as const } : {}),
    };
  }
}
