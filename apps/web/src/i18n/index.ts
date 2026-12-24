// Creates the i18next instance for the two languages; which one starts is decided by the shared resolveLocale.
// Components call useTranslation(); the LocaleProvider switches the language and the page direction.
import { FALLBACK_LOCALE, type Locale } from '@hrflow/shared';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { ar } from './locales/ar';
import { en } from './locales/en';

export type AppLocale = Locale;

export const resources = { ar, en } as const;

export function createI18n(initialLocale: AppLocale = FALLBACK_LOCALE) {
  const instance = i18next.createInstance();
  void instance.use(initReactI18next).init({
    resources,
    lng: initialLocale,
    fallbackLng: FALLBACK_LOCALE,
    defaultNS: 'common',
    ns: [
      'common',
      'auth',
      'legal',
      'validation',
      'errors',
      'shell',
      'designSystem',
      'table',
      'roles',
      'employees',
      'attendance',
      'team',
      'leave',
      'dashboard',
      'reports',
      'notifications',
      'settings',
      'profile',
      'audit',
      'demo',
      'payroll',
    ],
    interpolation: { escapeValue: false },
    initAsync: false,
    returnNull: false,
  });
  return instance;
}

export function directionOf(locale: AppLocale): 'rtl' | 'ltr' {
  return locale === 'ar' ? 'rtl' : 'ltr';
}
