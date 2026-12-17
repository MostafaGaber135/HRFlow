// Mobile number with its country: a country-code select (Egypt, +20, first) and the number as people type it.
// Always left to right, also in Arabic forms. PhoneField wires it to a form and stores the number as E.164.
import {
  dialCode,
  DEFAULT_PHONE_COUNTRY,
  PHONE_COUNTRIES,
  type PhoneCountry,
} from '@hrflow/shared';
import { useMemo, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Input } from './input';
import { Select } from './select';

export interface PhoneValue {
  country: PhoneCountry;
  text: string;
}

/** Country names in the page's language; "EG" itself if the browser has no name for it. */
export function useCountryName() {
  const { locale } = useLocale();
  return useMemo(() => {
    const names = new Intl.DisplayNames([locale], { type: 'region' });
    return (country: PhoneCountry) => names.of(country) ?? country;
  }, [locale]);
}

/** Egypt first, then every other country by its name in the page's language. */
function useCountryOptions() {
  const nameOf = useCountryName();
  const { locale } = useLocale();
  return useMemo(() => {
    const others = PHONE_COUNTRIES.filter((country) => country !== DEFAULT_PHONE_COUNTRY);
    const sorted = others
      .map((country) => ({ country, name: nameOf(country) }))
      .sort((a, b) => a.name.localeCompare(b.name, locale));
    return [{ country: DEFAULT_PHONE_COUNTRY, name: nameOf(DEFAULT_PHONE_COUNTRY) }, ...sorted];
  }, [nameOf, locale]);
}

type InputProps = Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'type'>;

interface PhoneInputProps extends InputProps {
  value: PhoneValue;
  onValueChange: (value: PhoneValue) => void;
}

export function PhoneInput({ value, onValueChange, disabled, ...inputProps }: PhoneInputProps) {
  const { t } = useTranslation();
  const options = useCountryOptions();
  return (
    <div dir="ltr" className="flex gap-2">
      <Select
        aria-label={t('countryCode')}
        className="w-28"
        value={value.country}
        disabled={disabled}
        onChange={(event) => {
          onValueChange({ ...value, country: event.target.value as PhoneCountry });
        }}
      >
        {options.map(({ country, name }) => (
          <option key={country} value={country}>
            {`${dialCode(country)} ${name}`}
          </option>
        ))}
      </Select>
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
