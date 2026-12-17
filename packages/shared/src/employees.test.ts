import { describe, expect, it } from 'vitest';
import { employeeInputSchema, employeeListQuerySchema, formatEmployeeNumber } from './employees.js';

const VALID = {
  nameAr: 'أحمد محمد',
  nameEn: '',
  email: ' Ahmed@Nile-Tech.example ',
  phone: '+20 100 000 0001',
  departmentId: '00000000-0000-4000-8000-000000000001',
  roleId: '00000000-0000-4000-8000-000000000002',
  joinedOn: '2026-12-14',
  active: true,
};

describe('employeeInputSchema', () => {
  it('accepts the drawer’s fields and normalises the email', () => {
    expect(employeeInputSchema.parse(VALID).email).toBe('ahmed@nile-tech.example');
    expect(employeeInputSchema.safeParse({ ...VALID, phone: '' }).success).toBe(true);
  });

  it('refuses a missing Arabic name, a bad email, phone or date, and foreign ids', () => {
    for (const change of [
      { nameAr: '  ' },
      { email: 'not-an-email' },
      { phone: 'call me' },
      { joinedOn: '14/12/2026' },
      { departmentId: 'it' },
    ])
      expect(employeeInputSchema.safeParse({ ...VALID, ...change }).success).toBe(false);
  });
});

describe('employeeListQuerySchema', () => {
  it('treats "all" and empty filters as no filter', () => {
    expect(
      employeeListQuerySchema.parse({ q: ' sara ', role: 'all', status: '', departmentId: 'all' }),
    ).toEqual({ q: 'sara' });
    expect(employeeListQuerySchema.safeParse({ role: 'owner' }).success).toBe(false);
  });
});

describe('formatEmployeeNumber', () => {
  it('pads to four digits and keeps longer numbers whole', () => {
    expect(formatEmployeeNumber(1)).toBe('EMP-0001');
    expect(formatEmployeeNumber(42)).toBe('EMP-0042');
    expect(formatEmployeeNumber(12345)).toBe('EMP-12345');
  });
});
