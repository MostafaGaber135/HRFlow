// Holds the active language ('ar' | 'en'), mirrors it to <html lang dir>, persists it, and feeds Radix the direction.
// Wrap the app once; read or change it with useLocale().
import { Direction } from 'radix-ui';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { resolveLocale } from '@hrflow/shared';
import { createI18n, directionOf, type AppLocale } from '@/i18n';

const LOCALE_STORAGE_KEY = 'hrflow.locale';

interface LocaleContextValue {
  locale: AppLocale;
  dir: 'rtl' | 'ltr';
  setLocale: (locale: AppLocale) => void;
}

const LocaleContext = createContext<LocaleContextValue | null>(null);

/** Before sign-in: the choice made on this device, else the browser's language. public/boot.js does the same. */
export function readDeviceLocale(): AppLocale {
  return resolveLocale({
    device: window.localStorage.getItem(LOCALE_STORAGE_KEY),
    browser: navigator.languages,
  });
}

function applyLocaleToDocument(locale: AppLocale): void {
  document.documentElement.lang = locale;
  document.documentElement.dir = directionOf(locale);
}

interface LocaleProviderProps {
  children: ReactNode;
  initialLocale?: AppLocale;
}

export function LocaleProvider({ children, initialLocale }: LocaleProviderProps) {
  const [locale, setLocaleState] = useState<AppLocale>(() => initialLocale ?? readDeviceLocale());
  const [i18n] = useState(() => createI18n(locale));

  useEffect(() => {
    applyLocaleToDocument(locale);
    void i18n.changeLanguage(locale);
  }, [locale, i18n]);

  const value = useMemo(
    () => ({
      locale,
      dir: directionOf(locale),
      // Only a choice is stored: a guessed language keeps following the browser.
      setLocale: (next: AppLocale) => {
        window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
        // At once, not after the render: requests sent because of the change carry the new language.
        applyLocaleToDocument(next);
        setLocaleState(next);
      },
    }),
    [locale],
  );

  return (
    <LocaleContext.Provider value={value}>
      <I18nextProvider i18n={i18n}>
        <Direction.Provider dir={value.dir}>{children}</Direction.Provider>
      </I18nextProvider>
    </LocaleContext.Provider>
  );
}

export function useLocale(): LocaleContextValue {
  const context = useContext(LocaleContext);
  if (!context) {
    throw new Error('useLocale must be used inside <LocaleProvider>');
  }
  return context;
}
