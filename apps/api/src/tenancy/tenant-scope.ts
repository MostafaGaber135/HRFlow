// Pure rules that rewrite Prisma query arguments so they only touch one company's rows.
// Used by the tenant Prisma extension; kept free of Prisma types so every branch is unit-tested.

/** Every model that carries companyId. Company itself is scoped by its own id. */
export const TENANT_MODELS: ReadonlySet<string> = new Set([
  'Department',
  'Role',
  'RolePermission',
  'User',
  'Attendance',
  'LeaveType',
  'LeaveBalance',
  'LeaveAdjustment',
  'LeaveRequest',
  'LeaveRequestYear',
  'RequestComment',
  'AuditLog',
  'Notification',
  'Holiday',
  'RefreshToken',
  'PasswordToken',
  'KnownDevice',
  'SignInAlert',
  'EmployeeSalary',
  'PayItem',
  'PayrollRun',
  'Payslip',
  'PayslipLine',
  'PayrollDayDecision',
  'PayrollManualFields',
  'PayrollAdjustment',
]);

const COMPANY_MODEL = 'Company';

const WHERE_OPERATIONS = new Set([
  'findUnique',
  'findUniqueOrThrow',
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'count',
  'aggregate',
  'groupBy',
  'update',
  'updateMany',
  'updateManyAndReturn',
  'delete',
  'deleteMany',
]);
const CREATE_OPERATIONS = new Set(['create']);
const CREATE_MANY_OPERATIONS = new Set(['createMany', 'createManyAndReturn']);

type Arguments = Record<string, unknown>;
type Row = Record<string, unknown>;

export function isScopedModel(model: string | undefined): model is string {
  return model !== undefined && (TENANT_MODELS.has(model) || model === COMPANY_MODEL);
}

function tenantKeyOf(model: string): 'id' | 'companyId' {
  return model === COMPANY_MODEL ? 'id' : 'companyId';
}

function withTenant(row: unknown, key: string, companyId: string): Row {
  return { ...((row ?? {}) as Row), [key]: companyId };
}

/**
 * Returns new arguments whose filter and written rows are pinned to `companyId`.
 * A companyId supplied by the caller is overwritten, never trusted. Unknown operations are refused.
 */
export function scopeArguments(
  model: string,
  operation: string,
  args: Arguments | undefined,
  companyId: string,
): Arguments {
  const key = tenantKeyOf(model);
  const input: Arguments = args ?? {};
  if (WHERE_OPERATIONS.has(operation)) {
    return { ...input, where: withTenant(input.where, key, companyId) };
  }
  if (model === COMPANY_MODEL) {
    throw new Error(`Operation ${operation} on Company is not allowed through the tenant client`);
  }
  if (CREATE_OPERATIONS.has(operation)) {
    return { ...input, data: withTenant(input.data, key, companyId) };
  }
  if (CREATE_MANY_OPERATIONS.has(operation)) {
    const rows = Array.isArray(input.data) ? input.data : [input.data];
    return { ...input, data: rows.map((row) => withTenant(row, key, companyId)) };
  }
  if (operation === 'upsert') {
    return {
      ...input,
      where: withTenant(input.where, key, companyId),
      create: withTenant(input.create, key, companyId),
    };
  }
  throw new Error(`Operation ${operation} is not supported by the tenant client`);
}
