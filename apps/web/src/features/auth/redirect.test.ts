import { describe, expect, it } from 'vitest';
import { safeRedirectPath } from './redirect';

describe('safeRedirectPath', () => {
  it('keeps paths inside the app', () => {
    expect(safeRedirectPath('/requests')).toBe('/requests');
    expect(safeRedirectPath('/admin/employees')).toBe('/admin/employees');
  });

  it('drops anything that could leave the app or loop back to sign-in', () => {
    for (const value of [
      '//evil.example',
      'https://evil.example',
      '/\\evil.example',
      'javascript:alert(1)',
      '/login',
      42,
      undefined,
    ]) {
      expect(safeRedirectPath(value)).toBeUndefined();
    }
  });
});
