import { TEAM_SIZES } from '@hrflow/shared';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { formatNumberRange, isolateLtr, isolateNumbers, Ltr } from './bidi';

const LRI = '⁦';
const PDI = '⁩';

describe('bidi helpers', () => {
  it('isolates a range so Arabic pages keep "1–10" in order', () => {
    expect(formatNumberRange('1-10')).toBe(`${LRI}1–10${PDI}`);
    expect(TEAM_SIZES.map(formatNumberRange)).toEqual([
      `${LRI}1–10${PDI}`,
      `${LRI}11–50${PDI}`,
      `${LRI}51–200${PDI}`,
      `${LRI}201+${PDI}`,
    ]);
  });

  it('isolates only the number runs of a mixed sentence', () => {
    expect(isolateNumbers('تم تسجيل الحضور · 08:52 ص')).toBe(
      `تم تسجيل الحضور · ${LRI}08:52${PDI} ص`,
    );
    expect(isolateNumbers('من 08:00–17:00 يوميًا')).toBe(`من ${LRI}08:00–17:00${PDI} يوميًا`);
    expect(isolateNumbers('الفترة 2026/12/01 - 2026/12/03')).toBe(
      `الفترة ${LRI}2026/12/01${PDI} - ${LRI}2026/12/03${PDI}`,
    );
    expect(isolateNumbers('بدون أرقام')).toBe('بدون أرقام');
  });

  it('never wraps text twice', () => {
    const once = isolateNumbers('5 أيام من 21');
    expect(isolateNumbers(once)).toBe(once);
    expect(isolateLtr(isolateLtr('EMP-0042'))).toBe(`${LRI}EMP-0042${PDI}`);
  });

  it('renders <Ltr> as a left-to-right <bdi>', () => {
    const { container } = render(
      <p dir="rtl">
        رقم الموظف <Ltr>EMP-0042</Ltr>
      </p>,
    );
    const isolate = container.querySelector('bdi');
    expect(isolate?.getAttribute('dir')).toBe('ltr');
    expect(isolate?.textContent).toBe('EMP-0042');
  });
});
