import type { RoleSummary } from '@hrflow/shared';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { usePermissionDraft } from './use-permission-draft';

const EMPLOYEE: RoleSummary = {
  id: '00000000-0000-4000-8000-000000000100',
  key: 'employee',
  name: { ar: 'موظف', en: 'Employee' },
  locked: false,
  payrollEditable: false,
  permissions: ['att.self', 'lv.req'],
};
const ADMIN: RoleSummary = {
  id: '00000000-0000-4000-8000-000000000102',
  key: 'admin',
  name: { ar: 'مدير الشركة', en: 'Company Admin' },
  locked: true,
  payrollEditable: false,
  permissions: ['att.self'],
};
const ROLES = [EMPLOYEE, ADMIN];

describe('usePermissionDraft', () => {
  it('tracks edits, reports only changed roles and returns to clean when undone', () => {
    const { result } = renderHook(() => usePermissionDraft(ROLES));
    expect(result.current.dirty).toBe(false);
    act(() => {
      result.current.toggle(EMPLOYEE, 'att.team', true);
    });
    expect(result.current.isGranted(EMPLOYEE, 'att.team')).toBe(true);
    expect(result.current.changes).toEqual({
      roles: [{ roleId: EMPLOYEE.id, permissions: ['att.self', 'lv.req', 'att.team'] }],
    });
    act(() => {
      result.current.toggle(EMPLOYEE, 'att.team', false);
    });
    expect(result.current.dirty).toBe(false);
  });

  it('never edits the locked role and Discard drops every edit', () => {
    const { result } = renderHook(() => usePermissionDraft(ROLES));
    act(() => {
      result.current.toggle(ADMIN, 'att.self', false);
      result.current.toggle(EMPLOYEE, 'lv.req', false);
    });
    expect(result.current.isGranted(ADMIN, 'att.self')).toBe(true);
    expect(result.current.changes?.roles.map((role) => role.roleId)).toEqual([EMPLOYEE.id]);
    act(() => {
      result.current.reset();
    });
    expect(result.current.dirty).toBe(false);
    expect(result.current.isGranted(EMPLOYEE, 'lv.req')).toBe(true);
  });
});
