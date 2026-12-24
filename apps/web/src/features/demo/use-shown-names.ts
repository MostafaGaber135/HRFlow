// Names are stored in Arabic and English, and most forms show both. The public demo speaks one language at a time, so
// there only the name in the language on screen is shown.
import { useLocale } from '@/app/providers/locale-provider';
import { useIsDemo } from './use-is-demo';

export interface ShownNames {
  ar: boolean;
  en: boolean;
  /** True outside the demo. */
  both: boolean;
}

export function useShownNames(): ShownNames {
  const isDemo = useIsDemo();
  const { locale } = useLocale();
  return { ar: !isDemo || locale === 'ar', en: !isDemo || locale === 'en', both: !isDemo };
}
