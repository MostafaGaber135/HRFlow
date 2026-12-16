import { DEFAULT_ROLE_PERMISSIONS } from '@hrflow/shared';
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useSessionStore } from '@/features/auth/session-store';
import { can, useCan } from './can';

function signInWith(permissions: (typeof DEFAULT_ROLE_PERMISSIONS)['admin']) {
  useSessionStore.getState().setSession({
    accessToken: 'token',
    expiresIn: 900,
    user: {
      id: '00000000-0000-4000-8000-000000000001',
      email: 'someone@example.com',
      name: { ar: 'س', en: 'S' },
      role: { key: 'employee', name: { ar: 'موظف', en: 'Employee' } },
      permissions: [...permissions],
      company: { id: '00000000-0000-4000-8000-000000000002', name: { ar: 'ش', en: 'C' } },
      locale: null,
    },
  });
}

afterEach(() => {
  useSessionStore.getState().clearSession();
});

describe('can', () => {
  it('needs every key and denies without a session', () => {
    expect(can(DEFAULT_ROLE_PERMISSIONS.manager, 'att.team', 'lv.team')).toBe(true);
    expect(can(DEFAULT_ROLE_PERMISSIONS.manager, 'att.team', 'pp.roles')).toBe(false);
    expect(can(undefined, 'att.self')).toBe(false);
  });
});

describe('useCan', () => {
  it('follows the session as permissions change', () => {
    signInWith(DEFAULT_ROLE_PERMISSIONS.employee);
    const { result } = renderHook(() => useCan('pp.roles'));
    expect(result.current).toBe(false);
    act(() => {
      signInWith(DEFAULT_ROLE_PERMISSIONS.admin);
    });
    expect(result.current).toBe(true);
    act(() => {
      useSessionStore.getState().clearSession();
    });
    expect(result.current).toBe(false);
  });
});
