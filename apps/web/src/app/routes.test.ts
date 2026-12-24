import { DEFAULT_ROLE_PERMISSIONS, type PermissionKey } from '@hrflow/shared';
import { isRedirect } from '@tanstack/react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { useSessionStore } from '@/features/auth/session-store';
import type { AppPath } from '@/features/shell/navigation';
import { NoAccessError } from './no-access';
import { requirePermissionFor } from './routes';

function signInWith(permissions: readonly PermissionKey[]) {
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

/** 'no access', where the guard sends the user, or null when the page may open. */
function guardTarget(path: AppPath): string | null {
  try {
    requirePermissionFor(path)();
    return null;
  } catch (error) {
    if (error instanceof NoAccessError) return 'no access';
    if (isRedirect(error)) return String(error.options.to);
    throw error;
  }
}

afterEach(() => {
  useSessionStore.getState().clearSession();
});

describe('requirePermissionFor', () => {
  it('opens the roles screen for the Company Admin only', () => {
    signInWith(DEFAULT_ROLE_PERMISSIONS.admin);
    expect(guardTarget('/admin/roles')).toBeNull();
    signInWith(DEFAULT_ROLE_PERMISSIONS.manager);
    expect(guardTarget('/admin/roles')).toBe('no access');
    signInWith(DEFAULT_ROLE_PERMISSIONS.employee);
    expect(guardTarget('/admin/roles')).toBe('no access');
  });

  it('refuses employees the team and admin pages, and managers the admin pages', () => {
    signInWith(DEFAULT_ROLE_PERMISSIONS.employee);
    for (const path of [
      '/dashboard',
      '/approvals',
      '/team',
      '/reports',
      '/admin/employees',
      '/admin/settings',
      '/admin/audit',
    ] as const)
      expect(guardTarget(path)).toBe('no access');
    signInWith(DEFAULT_ROLE_PERMISSIONS.manager);
    expect(guardTarget('/approvals')).toBeNull();
    expect(guardTarget('/admin/settings')).toBe('no access');
    expect(guardTarget('/admin/audit')).toBe('no access');
    expect(guardTarget('/admin/payroll')).toBe('no access');
  });

  it('sends a user with no usable screen to sign-in instead of looping', () => {
    signInWith([]);
    expect(guardTarget('/home')).toBe('/login');
  });
});
