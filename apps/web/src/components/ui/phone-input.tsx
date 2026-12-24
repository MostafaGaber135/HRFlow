// Mobile number with its country: the country field shows only a flag and the dial code ("+20"); its list names the
// countries, popular Arab countries first, and finds them by Arabic name, English name or code. The number is typed
// as people write it at home. Always left to right, also in Arabic forms; PhoneField stores the number as E.164.
import { dialCode, PHONE_COUNTRIES, type PhoneCountry } from '@hrflow/shared';
import { useMemo, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Combobox, type ComboboxOption } from './combobox';
import { CountryFlag } from './country-flag';
import { Input } from './input';

export interface PhoneValue {
  country: PhoneCountry;
  text: string;
}

/** Shown first, in this order: where most of our people live and work. */
export const POPULAR_PHONE_COUNTRIES: readonly PhoneCountry[] = [
  'EG',
  'SA',
  'AE',
  'KW',
  'QA',
  'JO',
  'BH',
  'OM',
  'IQ',
  'LB',
  'MA',
];

function regionNames(locale: string) {
  const names = new Intl.DisplayNames([locale], { type: 'region' });
  return (country: PhoneCountry) => names.of(country) ?? country;
}

/** Country names in the page's language; "EG" itself if the browser has no name for it. */
export function useCountryName() {
  const { locale } = useLocale();
  return useMemo(() => regionNames(locale), [locale]);
}

/** The popular countries first, then every other country by its name in the page's language. */
export function phoneCountryOptions(locale: 'ar' | 'en'): ComboboxOption[] {
  const nameOf = regionNames(locale);
  const arabic = regionNames('ar');
  const english = regionNames('en');
  const option = (country: PhoneCountry): ComboboxOption => ({
    value: country,
    label: nameOf(country),
    keywords: [arabic(country), english(country), dialCode(country), country],
    leading: <CountryFlag country={country} />,
    trailing: (
      <span dir="ltr" className="pe-6 text-ink-muted tabular-nums">
        {dialCode(country)}
      </span>
    ),
  });
  const popular = new Set<PhoneCountry>(POPULAR_PHONE_COUNTRIES);
  const others = PHONE_COUNTRIES.filter((country) => !popular.has(country))
    .map(option)
    .sort((a, b) => a.label.localeCompare(b.label, locale));
  return [...POPULAR_PHONE_COUNTRIES.map(option), ...others];
}

type InputProps = Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'type'>;

interface PhoneInputProps extends InputProps {
  value: PhoneValue;
  onValueChange: (value: PhoneValue) => void;
}

function CountryPicker({
  value,
  onValueChange,
  disabled,
}: Omit<PhoneInputProps, keyof InputProps> & { disabled?: boolean }) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const nameOf = useCountryName();
  const options = useMemo(() => phoneCountryOptions(locale), [locale]);
  const country = value.country;
  return (
    <Combobox
      aria-label={`${t('countryCode')}: ${nameOf(country)} ${dialCode(country)}`}
      className="w-32 shrink-0"
      listClassName="min-w-[min(18rem,calc(100vw-16px))]"
      value={country}
      disabled={disabled}
      options={options}
      searchLabel={t('searchCountries')}
      emptyText={t('noMatches')}
      renderValue={() => (
        <>
          <CountryFlag country={country} />
          <span dir="ltr" className="shrink-0 tabular-nums">
            {dialCode(country)}
          </span>
        </>
      )}
      onValueChange={(next) => {
        onValueChange({ ...value, country: next as PhoneCountry });
      }}
    />
  );
}

export function PhoneInput({ value, onValueChange, disabled, ...inputProps }: PhoneInputProps) {
  return (
    <div dir="ltr" className="flex gap-2">
      <CountryPicker value={value} onValueChange={onValueChange} disabled={disabled} />
      <Input
        {...inputProps}
        className="min-w-0 flex-1"
        type="tel"
        dir="ltr"
        autoComplete="tel-national"
        inputMode="tel"
        disabled={disabled}
        value={value.text}
        onChange={(event) => {
          onValueChange({ ...value, text: event.target.value });
        }}
      />
    </div>
  );
}
