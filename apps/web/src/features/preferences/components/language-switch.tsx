// العربية / English switch from the prototype's auth and top bars; phones switch from the account menu instead.
// Changing it sets lang and dir on <html> through LocaleProvider and saves it for signed-in people.
import { useTranslation } from 'react-i18next';
import { useLanguage } from '@/features/preferences/use-language';
import { SegmentedControl } from '@/components/ui/segmented-control';
import type { AppLocale } from '@/i18n';

export function LanguageSwitch({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { t: tShell } = useTranslation('shell');
  const { locale, choose } = useLanguage();
  const options = [
    { value: 'ar', label: t('languageArabic') },
    { value: 'en', label: t('languageEnglish') },
  ] as const;
  return (
    <SegmentedControl<AppLocale>
      className={className}
      label={tShell('language')}
      value={locale}
      options={options}
      onValueChange={choose}
    />
  );
}
