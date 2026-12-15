import { describe, expect, it } from 'vitest';
import { createI18n } from './index';

describe('Arabic day counts follow the grammar rules from the design', () => {
  const i18n = createI18n('ar');
  const days = (count: number) => i18n.t('dayCount', { count });

  it.each([
    [1, 'يوم واحد'],
    [2, 'يومان'],
    [3, '3 أيام'],
    [10, '10 أيام'],
    [11, '11 يومًا'],
    [21, '21 يومًا'],
    [100, '100 يوم'],
  ])('%i -> %s', (count, expected) => {
    expect(days(count)).toBe(expected);
  });
});

describe('English day counts', () => {
  const i18n = createI18n('en');

  it('uses singular and plural', () => {
    expect(i18n.t('dayCount', { count: 1 })).toBe('1 day');
    expect(i18n.t('dayCount', { count: 3 })).toBe('3 days');
  });
});

describe('the Team attendance footer counts employees correctly', () => {
  const footer = (locale: 'ar' | 'en', count: number) =>
    createI18n(locale).t('team:footer', { count, date: 'D' });

  it.each([
    [1, '1 employee · D'],
    [2, '2 employees · D'],
    [7, '7 employees · D'],
  ])('English %i -> %s', (count, expected) => {
    expect(footer('en', count)).toBe(expected);
  });

  it.each([
    [1, 'موظف واحد · D'],
    [2, 'موظفان · D'],
    [7, '7 موظفين · D'],
    [11, '11 موظفًا · D'],
    [100, '100 موظف · D'],
  ])('Arabic %i -> %s', (count, expected) => {
    expect(footer('ar', count)).toBe(expected);
  });
});
