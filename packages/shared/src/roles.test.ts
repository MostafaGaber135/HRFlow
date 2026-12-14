import { describe, expect, it } from 'vitest';
import { updateRolePermissionsSchema } from './roles.js';

const ROLE_A = '00000000-0000-4000-8000-00000000000a';
const ROLE_B = '00000000-0000-4000-8000-00000000000b';

describe('updateRolePermissionsSchema', () => {
  it('accepts known keys and removes duplicates', () => {
    const parsed = updateRolePermissionsSchema.parse({
      roles: [{ roleId: ROLE_A, permissions: ['lv.req', 'lv.req', 'att.self'] }],
    });
    expect(parsed.roles[0]?.permissions).toEqual(['lv.req', 'att.self']);
  });

  it('refuses unknown permission keys, bad ids, empty and duplicate roles', () => {
    expect(
      updateRolePermissionsSchema.safeParse({ roles: [{ roleId: ROLE_A, permissions: ['root'] }] })
        .success,
    ).toBe(false);
    expect(
      updateRolePermissionsSchema.safeParse({ roles: [{ roleId: 'role-1', permissions: [] }] })
        .success,
    ).toBe(false);
    expect(updateRolePermissionsSchema.safeParse({ roles: [] }).success).toBe(false);
    const duplicate = {
      roles: [
        { roleId: ROLE_B, permissions: [] },
        { roleId: ROLE_B, permissions: ['lv.req'] },
      ],
    };
    expect(updateRolePermissionsSchema.safeParse(duplicate).success).toBe(false);
  });
});
