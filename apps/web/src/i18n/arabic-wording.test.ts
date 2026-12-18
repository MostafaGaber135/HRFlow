// Guards the Arabic fixes of phase 9b: wording mistakes found in the audit must not come back.
import { describe, expect, it } from 'vitest';
import { ar } from './locales/ar';

function allStrings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(allStrings);
  if (value && typeof value === 'object') return Object.values(value).flatMap(allStrings);
  return [];
}

const strings = allStrings(ar);

describe('Arabic wording', () => {
  it.each([
    ['"مديرو" after a preposition', /مديرو/],
    ['an adjective without "ال" after "الإجازة"', /الإجازة (سنوية|مرضية|عارضة)/],
    ['"الإجازة" before a noun phrase such as "الوضع"', /الإجازة (إجازة|الوضع|الحج|الامتحان|يوم)/],
    ['the calque "بواسطة"', /بواسطة/],
    ['"مدير النظام" instead of the role name "مدير الشركة"', /مدير النظام/],
    ['"إيقاف" where the app says "تعطيل"', /إيقاف حساب/],
  ])('has no %s', (_label, pattern) => {
    expect(strings.filter((text) => pattern.test(text))).toEqual([]);
  });

  it('names each leave balance with the definite adjective', () => {
    expect(ar.attendance.balance_annual).toBe('رصيد الإجازة السنوية');
    expect(ar.attendance.balance_sick).toBe('رصيد الإجازة المرضية');
    expect(ar.attendance.balance_casual).toBe('رصيد الإجازة العارضة');
  });
});
