// Lets a service that uses TenantPrismaService work inside a transaction that is already open, so that its work is
// saved or undone together with everything else. Queries are pinned to the caller's company by the same rules.
import type { Prisma } from '../generated/prisma/client.js';
import { requireCompanyId } from './request-context.js';
import type { TenantClient, TenantPrismaService } from './tenant-prisma.service.js';
import { isScopedModel, scopeArguments } from './tenant-scope.js';

type Operation = (args: unknown) => unknown;

function scopedModel(delegate: object, model: string): object {
  return new Proxy(delegate, {
    get(target, operation) {
      const run: unknown = Reflect.get(target, operation);
      if (typeof operation !== 'string' || typeof run !== 'function') return run;
      return (args?: Record<string, unknown>) =>
        (run as Operation).call(target, scopeArguments(model, operation, args, requireCompanyId()));
    },
  });
}

/** Its own `$transaction` starts nothing new: the work simply joins the open one. */
export function tenantInside(tx: Prisma.TransactionClient): TenantPrismaService {
  const db: object = new Proxy(tx, {
    get(target, property) {
      if (property === '$transaction') return (work: (inside: object) => unknown) => work(db);
      const value: unknown = Reflect.get(target, property);
      if (typeof property !== 'string') return value;
      const model = property.charAt(0).toUpperCase() + property.slice(1);
      return isScopedModel(model) && typeof value === 'object' && value !== null
        ? scopedModel(value, model)
        : value;
    },
  });
  return { db: db as TenantClient };
}
