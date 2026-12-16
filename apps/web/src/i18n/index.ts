// Creates the i18next instance with Arabic as the default language and English as the twin.
// Components call useTranslation(); the LocaleProvider switches the language and the page direction.
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { ar } from './locales/ar';
import { en } from './locales/en';

export const SUPPORTED_LOCALES = ['ar', 'en'] as const;
export type AppLocale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: AppLocale = 'ar';

export const resources = { ar, en } as const;

export function createI18n(initialLocale: AppLocale = DEFAULT_LOCALE) {
  const instance = i18next.createInstance();
  void instance.use(initReactI18next).init({
    resources,
    lng: initialLocale,
    fallbackLng: DEFAULT_LOCALE,
    defaultNS: 'common',
    ns: [
      'common',
      'auth',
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
