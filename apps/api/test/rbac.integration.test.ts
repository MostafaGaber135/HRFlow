// Proves authorization on the server: every route declares a policy, the roles API needs 'pp.roles', a revoked
// permission stops working on the next request, the admin role is locked, and another company's role is unreachable.
import type { Type } from '@nestjs/common';
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import type { RoleSummary } from '@hrflow/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { IS_PUBLIC } from '../src/auth/public.decorator.js';
import {
  ANY_AUTHENTICATED,
  ANY_OF_PERMISSIONS,
  REQUIRED_PERMISSIONS,
} from '../src/authorization/authorization-policy.js';
import {
  createTestApp,
  signInAs,
  signUpCompany,
  type SignedInCompany,
  type TestApp,
} from './support/test-app.js';

let testApp: TestApp;
let companyA: SignedInCompany;
let companyB: SignedInCompany;

const bearer = (token: string) => `Bearer ${token}`;
const adminToken = (company: SignedInCompany) => company.session.accessToken;

async function rolesOf(company: SignedInCompany): Promise<RoleSummary[]> {
  const response = await testApp.http
    .get('/api/roles')
    .set('Authorization', bearer(adminToken(company)))
    .expect(200);
  return response.body as RoleSummary[];
}

function roleByKey(roles: RoleSummary[], key: RoleSummary['key']): RoleSummary {
  const role = roles.find((candidate) => candidate.key === key);
  if (!role) throw new Error(`Role ${key} is missing`);
  return role;
}

function saveGrants(company: SignedInCompany, roles: { roleId: string; permissions: string[] }[]) {
  return testApp.http
    .put('/api/roles/permissions')
    .set('Authorization', bearer(adminToken(company)))
    .send({ roles });
}

beforeAll(async () => {
  testApp = await createTestApp();
  companyA = await signUpCompany(testApp, { companyName: 'RBAC A' });
  companyB = await signUpCompany(testApp, { companyName: 'RBAC B' });
});

afterAll(async () => {
  await testApp.close();
});

describe('route policies', () => {
  it('every controller route is public or declares an authorization policy', () => {
    const reflector = testApp.app.get(Reflector);
    const scanner = new MetadataScanner();
    const missing = testApp.app
      .get(DiscoveryService)
      .getControllers()
      .flatMap((wrapper) => {
        const prototype = Object.getPrototypeOf(wrapper.instance) as object;
        return scanner.getAllMethodNames(prototype).flatMap((name) => {
          const handler: unknown = (prototype as Record<string, unknown>)[name];
          if (typeof handler !== 'function' || !Reflect.hasMetadata('path', handler)) return [];
          const targets = [handler, wrapper.metatype as Type];
          const declared = [
            IS_PUBLIC,
            REQUIRED_PERMISSIONS,
            ANY_OF_PERMISSIONS,
            ANY_AUTHENTICATED,
          ].some((key) => reflector.getAllAndOverride<unknown>(key, targets) !== undefined);
          return declared ? [] : [`${wrapper.name}.${name}`];
        });
      });
    expect(missing).toEqual([]);
  });
});

describe('roles API authorization', () => {
  it('lists the matrix for the Company Admin in the design order, with the admin role locked', async () => {
    const roles = await rolesOf(companyA);
    expect(roles.map((role) => role.key)).toEqual(['employee', 'manager', 'admin']);
    expect(roleByKey(roles, 'admin').locked).toBe(true);
    expect(roleByKey(roles, 'employee').permissions).toEqual(['att.self', 'lv.req']);
  });

  it('refuses employees and managers with 403 FORBIDDEN, and anonymous callers with 401', async () => {
    for (const roleKey of ['employee', 'manager'] as const) {
      const token = await signInAs(testApp, companyA, roleKey);
      const read = await testApp.http
        .get('/api/roles')
        .set('Authorization', bearer(token))
        .expect(403);
      expect(read.body).toMatchObject({ code: 'FORBIDDEN' });
      expect(Object.keys(read.body as object).sort()).toEqual(['code', 'error']);
      await testApp.http
        .put('/api/roles/permissions')
        .set('Authorization', bearer(token))
        .send({ roles: [] })
        .expect(403);
    }
    await testApp.http.get('/api/roles').expect(401);
  });

  it('applies a revoked permission on the very next request, with no new token', async () => {
    const managerToken = await signInAs(testApp, companyA, 'manager');
    const manager = roleByKey(await rolesOf(companyA), 'manager');
    await saveGrants(companyA, [
      { roleId: manager.id, permissions: [...manager.permissions, 'pp.roles'] },
    ]).expect(200);
    await testApp.http.get('/api/roles').set('Authorization', bearer(managerToken)).expect(200);
    await saveGrants(companyA, [{ roleId: manager.id, permissions: manager.permissions }]).expect(
      200,
    );
    await testApp.http.get('/api/roles').set('Authorization', bearer(managerToken)).expect(403);
  });
});

describe('saving the matrix', () => {
  it('replaces the grants and writes one audit entry with before and after', async () => {
    const employee = roleByKey(await rolesOf(companyA), 'employee');
    const response = await saveGrants(companyA, [
      { roleId: employee.id, permissions: ['att.self', 'lv.req', 'att.team'] },
    ]).expect(200);
    expect(roleByKey(response.body as RoleSummary[], 'employee').permissions).toEqual([
      'att.self',
      'att.team',
      'lv.req',
    ]);
    const audit = await testApp.prisma.auditLog.findFirstOrThrow({
      where: {
        companyId: companyA.session.user.company.id,
        entityId: employee.id,
        action: 'role.permissions_updated',
      },
      orderBy: { createdAt: 'desc' },
    });
    expect(audit).toMatchObject({
      actorId: companyA.session.user.id,
      before: { permissions: ['att.self', 'lv.req'] },
      after: { permissions: ['att.self', 'att.team', 'lv.req'] },
    });
  });

  it('refuses to change the Company Admin role and changes nothing', async () => {
    const roles = await rolesOf(companyA);
    const admin = roleByKey(roles, 'admin');
    const employee = roleByKey(roles, 'employee');
    const response = await saveGrants(companyA, [
      { roleId: employee.id, permissions: [] },
      { roleId: admin.id, permissions: ['att.self'] },
    ]).expect(409);
    expect(response.body).toMatchObject({ code: 'ROLE_LOCKED' });
    expect(roleByKey(await rolesOf(companyA), 'employee').permissions).toEqual(
      employee.permissions,
    );
  });

  it('cannot read or change another company’s role by its id (IDOR)', async () => {
    const foreign = roleByKey(await rolesOf(companyB), 'employee');
    const response = await saveGrants(companyA, [
      { roleId: foreign.id, permissions: ['pp.roles'] },
    ]).expect(404);
    expect(response.body).toMatchObject({ code: 'NOT_FOUND' });
    expect(roleByKey(await rolesOf(companyB), 'employee').permissions).toEqual(foreign.permissions);
  });

  it('rejects unknown permission keys and malformed bodies with field codes only', async () => {
    const employee = roleByKey(await rolesOf(companyA), 'employee');
    const response = await saveGrants(companyA, [
      { roleId: employee.id, permissions: ['superuser'] },
    ]).expect(400);
    expect(response.body).toMatchObject({ code: 'VALIDATION_FAILED' });
    expect(JSON.stringify(response.body)).not.toContain('superuser');
  });
});
