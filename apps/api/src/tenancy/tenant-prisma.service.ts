// The Prisma client feature code must use for tenant data: every query is pinned to the caller's company.
// Inject TenantPrismaService and use `.db` (e.g. this.tenant.db.user.findMany()); companyId comes from the token.
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { requireCompanyId } from './request-context.js';
import { isScopedModel, scopeArguments } from './tenant-scope.js';

function createTenantClient(prisma: PrismaService) {
  return prisma.$extends({
    name: 'tenant-scope',
    query: {
      $allModels: {
        $allOperations({ model, operation, args, query }) {
          if (!isScopedModel(model)) return query(args);
          return query(scopeArguments(model, operation, args, requireCompanyId()));
        },
      },
    },
  });
}

export type TenantClient = ReturnType<typeof createTenantClient>;
/** The client inside `db.$transaction(async (tx) => …)`; the full client also satisfies it. */
export type TenantTransaction = Parameters<Parameters<TenantClient['$transaction']>[0]>[0];

@Injectable()
export class TenantPrismaService {
  readonly db: TenantClient;

  constructor(prisma: PrismaService) {
    this.db = createTenantClient(prisma);
  }
}
