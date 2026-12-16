import { describe, expect, it } from 'vitest';
import { createI18n } from '@/i18n';
import { ageOf } from './use-notification-text';

const NOW = new Date('2026-12-14T06:52:10Z');

describe('ageOf', () => {
  it.each([
    ['2026-12-14T06:52:00Z', { unit: 'now' }],
    ['2026-12-14T06:32:10Z', { unit: 'minutes', count: 20 }],
    ['2026-12-14T05:30:00Z', { unit: 'hours', count: 1 }],
    ['2026-12-13T20:00:00Z', { unit: 'yesterday' }],
    ['2026-12-03T08:00:00Z', { unit: 'days', count: 11 }],
  ])('%s -> %j', (at, expected) => {
    expect(ageOf(new Date(at), NOW)).toEqual(expected);
  });

  it('counts days in the company time zone, where 22:30 UTC is already the next day', () => {
    expect(ageOf(new Date('2026-12-13T22:30:00Z'), NOW)).toEqual({ unit: 'hours', count: 8 });
  });
});

describe('plural forms', () => {
  it.each([
    [1, 'انضم موظف جديد هذا الشهر', '1 new employee joined this month'],
    [2, 'انضم موظفان جديدان هذا الشهر', '2 new employees joined this month'],
    [3, 'انضم 3 موظفين جدد هذا الشهر', '3 new employees joined this month'],
    [11, 'انضم 11 موظفًا جديدًا هذا الشهر', '11 new employees joined this month'],
  ])('%i new employees', (count, arabic, english) => {
    expect(createI18n('ar').t('notifications:text.employees.joined', { count })).toBe(arabic);
    expect(createI18n('en').t('notifications:text.employees.joined', { count })).toBe(english);
  });

  it.each([
    [1, 'منذ ساعة', '1 hour ago'],
    [2, 'منذ ساعتين', '2 hours ago'],
    [5, 'منذ 5 ساعات', '5 hours ago'],
    [12, 'منذ 12 ساعة', '12 hours ago'],
  ])('%i hours', (count, arabic, english) => {
    expect(createI18n('ar').t('notifications:age.hours', { count })).toBe(arabic);
    expect(createI18n('en').t('notifications:age.hours', { count })).toBe(english);
  });
});

describe('Arabic wording about people', () => {
  const text = (key: 'leave.commented' | 'attendance.checkedIn' | 'attendance.lateCheckIn') =>
    createI18n('ar').t(`notifications:text.${key}`, {
      name: 'سارة علي',
      code: 'R-1042',
      time: '09:34 ص',
    });

  it('names the action instead of using a verb that guesses a gender', () => {
    expect(text('leave.commented')).toBe('تعليق جديد من سارة علي على طلب الإجازة R-1042');
    expect(text('attendance.checkedIn')).toBe('تم تسجيل حضور سارة علي 09:34 ص');
    expect(text('attendance.lateCheckIn')).toBe('تسجيل حضور متأخر: سارة علي 09:34 ص');
  });
});
