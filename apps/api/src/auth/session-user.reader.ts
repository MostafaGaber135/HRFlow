// Builds the SessionUser the web needs after sign-in, refresh and on /auth/me: names, role, permissions, company.
// Permission keys come from the role's grants in the database, so a matrix change applies on the next refresh.
import { Injectable } from '@nestjs/common';
import { permissionKeySchema, type PermissionKey, type SessionUser } from '@hrflow/shared';
import { ApiException } from '../common/api-exception.js';
import { PrismaService } from '../database/prisma.service.js';

function knownPermissions(keys: string[]): PermissionKey[] {
  return keys.flatMap((key) => {
    const parsed = permissionKeySchema.safeParse(key);
    return parsed.success ? [parsed.data] : [];
  });
}

@Injectable()
export class SessionUserReader {
  constructor(private readonly prisma: PrismaService) {}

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
      permissions: knownPermissions(user.role.permissions.map((grant) => grant.permissionKey)),
      company: { id: user.company.id, name: { ar: user.company.nameAr, en: user.company.nameEn } },
    };
  }
}
