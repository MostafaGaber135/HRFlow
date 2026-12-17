// Mobile numbers: each country's own rules (libphonenumber's mobile metadata), stored as E.164, e.g. +201000000001.
// The web's PhoneInput and the API share these, so "01000000001" and "+20 100 000 0001" both become one value.
import {
  getCountries,
  getCountryCallingCode,
  getExampleNumber,
  parsePhoneNumberFromString,
  type CountryCode,
} from 'libphonenumber-js/mobile';
import examples from 'libphonenumber-js/mobile/examples';
import { z } from 'zod';

export type PhoneCountry = CountryCode;
export const DEFAULT_PHONE_COUNTRY: PhoneCountry = 'EG';
export const PHONE_MAX_LENGTH = 32;

export const PHONE_COUNTRIES: readonly PhoneCountry[] = getCountries();

export function isPhoneCountry(value: string): value is PhoneCountry {
  return (PHONE_COUNTRIES as readonly string[]).includes(value);
}

/** "+20" for Egypt. */
export function dialCode(country: PhoneCountry): string {
  return `+${getCountryCallingCode(country)}`;
}

/** The E.164 form of a valid mobile number, or null. A number without "+" is read in `country`. */
export function normalizePhone(value: string, country: PhoneCountry = DEFAULT_PHONE_COUNTRY) {
  const parsed = parsePhoneNumberFromString(value.trim(), country);
  return parsed?.isValid() ? parsed.number : null;
}

/** The country a stored E.164 number belongs to, for showing it in the picker. */
export function phoneCountryOf(value: string): PhoneCountry | undefined {
  return value.startsWith('+') ? parsePhoneNumberFromString(value)?.country : undefined;
}

/** What people type at home, e.g. "010 00000001" for Egypt; shown in the error text. */
export function examplePhone(country: PhoneCountry): string {
  return getExampleNumber(country, examples)?.formatNational() ?? dialCode(country);
}

/** How a stored number is typed at home, e.g. "010 00000001"; anything that does not parse stays as it is. */
export function nationalPhone(value: string): string {
  return parsePhoneNumberFromString(value)?.formatNational() ?? value;
}

/** "+20 10 00000001" for a stored number; anything that does not parse is shown as it is. */
export function formatPhone(value: string): string {
  return parsePhoneNumberFromString(value)?.formatInternational() ?? value;
}

/** Empty, or a valid mobile number in international form; the result is always E.164. */
export const phoneSchema = z.union([
  z.literal(''),
  z
    .string()
    .trim()
    .max(PHONE_MAX_LENGTH)
    .transform((value, context) => {
      const normalized = value.startsWith('+') ? normalizePhone(value) : null;
      if (normalized) return normalized;
      context.addIssue({ code: 'custom', message: 'invalid_phone' });
      return z.NEVER;
    }),
]);
