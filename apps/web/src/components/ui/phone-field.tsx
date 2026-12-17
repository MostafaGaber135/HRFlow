// A form's mobile number: label, PhoneInput and an error that names the chosen country with an example number.
// The form value is E.164 ("+201000000001") when the number is valid; otherwise what was typed, which fails phoneSchema.
import {
  DEFAULT_PHONE_COUNTRY,
  examplePhone,
  nationalPhone,
  normalizePhone,
  phoneCountryOf,
} from '@hrflow/shared';
import { useEffect, useRef, useState } from 'react';
import {
  useController,
  type Control,
  type FieldPathByValue,
  type FieldValues,
} from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { SERVER_ERROR_TYPE } from '@/features/auth/field-message';
import { Field } from './field';
import { PhoneInput, useCountryName, type PhoneValue } from './phone-input';

/** What the form stores for what is on screen: empty, E.164, or the typed text when it is not a valid number. */
export function phoneFormValue({ country, text }: PhoneValue): string {
  if (!text.trim()) return '';
  return normalizePhone(text, country) ?? text.trim();
}

/** What is on screen for a stored value: its country and the number as typed at home. */
export function phoneShownValue(stored: string): PhoneValue {
  const country = phoneCountryOf(stored);
  if (!country) return { country: DEFAULT_PHONE_COUNTRY, text: stored };
  return { country, text: nationalPhone(stored) };
}

/** Keeps the screen and the form in step; a value set from outside (a reset) replaces what is shown. */
function usePhoneValue(stored: string, onStore: (value: string) => void) {
  const [shown, setShown] = useState(() => phoneShownValue(stored));
  const lastStored = useRef(stored);
  useEffect(() => {
    if (stored === lastStored.current) return;
    lastStored.current = stored;
    setShown(phoneShownValue(stored));
  }, [stored]);
  const change = (next: PhoneValue) => {
    const typedCountry = next.text.trim().startsWith('+')
      ? phoneCountryOf(normalizePhone(next.text) ?? '')
      : undefined;
    const value = typedCountry ? { country: typedCountry, text: next.text } : next;
    setShown(value);
    lastStored.current = phoneFormValue(value);
    onStore(lastStored.current);
  };
  return { shown, change };
}

interface PhoneFieldProps<T extends FieldValues> {
  control: Control<T>;
  name: FieldPathByValue<T, string>;
  label: string;
  disabled?: boolean;
}

export function PhoneField<T extends FieldValues>({
  control,
  name,
  label,
  disabled,
}: PhoneFieldProps<T>) {
  const { t } = useTranslation('validation');
  const countryName = useCountryName();
  const { field, fieldState } = useController({ control, name });
  const { shown, change } = usePhoneValue(field.value, field.onChange);
  const { error } = fieldState;
  const ownMessage = t('phoneInvalid', {
    country: countryName(shown.country),
    example: examplePhone(shown.country),
  });
  const message = error?.type === SERVER_ERROR_TYPE && error.message ? error.message : ownMessage;
  return (
    <Field label={label} error={error ? message : undefined}>
      {(controlProps) => (
        <PhoneInput
          {...controlProps}
          ref={field.ref}
          name={field.name}
          onBlur={field.onBlur}
          disabled={disabled}
          placeholder={examplePhone(shown.country)}
          value={shown}
          onValueChange={change}
        />
      )}
    </Field>
  );
}
