// العربية / English switch from the prototype's auth and top bars; `compact` is the phone's one-letter button.
// Changing it sets lang and dir on <html> through LocaleProvider.
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { IconButton } from '@/components/ui/icon-button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import type { AppLocale } from '@/i18n';
import { cn } from '@/lib/cn';

export function LanguageSwitch({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { t: tShell } = useTranslation('shell');
  const { locale, setLocale } = useLocale();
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
      onValueChange={setLocale}
    />
  );
}

export function CompactLanguageSwitch({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { locale, setLocale } = useLocale();
  const other: AppLocale = locale === 'ar' ? 'en' : 'ar';
  return (
    <IconButton
      className={cn('text-ui-sm font-bold', className)}
      label={other === 'en' ? t('languageEnglish') : t('languageArabic')}
      onClick={() => {
        setLocale(other);
      }}
    >
      {other === 'en' ? 'EN' : 'ع'}
    </IconButton>
  );
}
