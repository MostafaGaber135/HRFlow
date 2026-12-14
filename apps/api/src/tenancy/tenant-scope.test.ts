import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { scopeArguments, TENANT_MODELS } from './tenant-scope.js';

const SCHEMA_PATH = fileURLToPath(new URL('../../prisma/schema.prisma', import.meta.url));
const COMPANY_A = '11111111-1111-4111-8111-111111111111';
const COMPANY_B = '22222222-2222-4222-8222-222222222222';

describe('scopeArguments', () => {
  it('adds the tenant to reads, including unique lookups by id', () => {
    expect(scopeArguments('User', 'findUnique', { where: { id: 'u1' } }, COMPANY_A)).toEqual({
      where: { id: 'u1', companyId: COMPANY_A },
    });
    expect(scopeArguments('User', 'findMany', undefined, COMPANY_A)).toEqual({
      where: { companyId: COMPANY_A },
    });
  });

  it('overwrites a companyId supplied by the caller instead of trusting it', () => {
    const scoped = scopeArguments(
      'LeaveRequest',
      'updateMany',
      { where: { companyId: COMPANY_B }, data: {} },
      COMPANY_A,
    );
    expect(scoped.where).toEqual({ companyId: COMPANY_A });
  });

  it('pins created rows to the tenant', () => {
    expect(
      scopeArguments(
        'Department',
        'create',
        { data: { code: 'it', companyId: COMPANY_B } },
        COMPANY_A,
      ),
    ).toEqual({
      data: { code: 'it', companyId: COMPANY_A },
    });
    const many = scopeArguments(
      'Holiday',
      'createMany',
      { data: [{ date: 'd1' }, { date: 'd2' }] },
      COMPANY_A,
    );
    expect(many.data).toEqual([
      { date: 'd1', companyId: COMPANY_A },
      { date: 'd2', companyId: COMPANY_A },
    ]);
  });

  it('scopes both the lookup and the created row of an upsert', () => {
    const scoped = scopeArguments(
      'LeaveBalance',
      'upsert',
      { where: { id: 'b1' }, create: {}, update: {} },
      COMPANY_A,
    );
    expect(scoped).toMatchObject({
      where: { id: 'b1', companyId: COMPANY_A },
      create: { companyId: COMPANY_A },
    });
  });

  it('scopes the Company model by its own id and refuses to create or delete companies', () => {
    expect(scopeArguments('Company', 'findFirst', {}, COMPANY_A)).toEqual({
      where: { id: COMPANY_A },
    });
    expect(() => scopeArguments('Company', 'create', { data: {} }, COMPANY_A)).toThrow();
  });

  it('refuses operations it does not know rather than letting them through unscoped', () => {
    expect(() => scopeArguments('User', 'findRaw', {}, COMPANY_A)).toThrow(/not supported/);
  });

  it('covers every model in schema.prisma that has a companyId column', () => {
    const schema = readFileSync(SCHEMA_PATH, 'utf8');
    const modelsWithCompanyId = [...schema.matchAll(/^model (\w+) \{([\s\S]*?)^\}/gm)]
      .filter(([, , body = '']) => /^\s+companyId\s/m.test(body))
      .map(([, name = '']) => name);
    expect(modelsWithCompanyId.length).toBeGreaterThan(0);
    expect([...TENANT_MODELS].sort()).toEqual(modelsWithCompanyId.sort());
  });
});
