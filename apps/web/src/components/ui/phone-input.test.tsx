// Phone input: the field shows a flag and the dial code only; the list puts popular Arab countries first and finds a
// country by its Arabic or English name or its code.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { LocaleProvider } from '@/app/providers/locale-provider';
import { flagUrl } from './country-flag';
import { phoneCountryOptions, PhoneInput, type PhoneValue } from './phone-input';

afterEach(cleanup);

describe('the country list', () => {
  it('starts with the popular Arab countries, then the rest by name', () => {
    const english = phoneCountryOptions('en').map((option) => option.value);
    expect(english.slice(0, 6)).toEqual(['EG', 'SA', 'AE', 'KW', 'QA', 'JO']);
    const rest = phoneCountryOptions('en')
      .slice(11)
      .map((option) => option.label);
    expect(rest).toEqual([...rest].sort((a, b) => a.localeCompare(b, 'en')));
    expect(new Set(english).size).toBe(english.length);
  });

  it('has an SVG flag file for every country', () => {
    const folder = join(
      dirname(createRequire(import.meta.url).resolve('country-flag-icons/package.json')),
      '3x2',
    );
    const missing = phoneCountryOptions('en').filter(
      (option) => !existsSync(join(folder, `${option.value}.svg`)),
    );
    expect(missing.map((option) => option.value)).toEqual([]);
    expect(flagUrl('EG')).toBe('/flags/EG.svg');
    expect(flagUrl('../x')).toBeUndefined();
  });
});

function Harness({ locale }: { locale: 'ar' | 'en' }) {
  const [value, setValue] = useState<PhoneValue>({ country: 'EG', text: '' });
  return (
    <LocaleProvider initialLocale={locale}>
      <PhoneInput aria-label="Mobile" value={value} onValueChange={setValue} />
      <output>{value.country}</output>
    </LocaleProvider>
  );
}

describe('the field', () => {
  it('shows the flag and +20, and names the country only to screen readers and in the list', () => {
    render(<Harness locale="en" />);
    const country = screen.getByRole('combobox', { name: 'Country code: Egypt +20' });
    expect(country).toHaveTextContent('+20');
    expect(country).not.toHaveTextContent('Egypt');
    expect(country.querySelector('img')).toHaveAttribute('src', '/flags/EG.svg');
  });

  it.each([
    ['en', 'السعودية', 'SA'],
    ['ar', 'Kuwait', 'KW'],
    ['en', '+974', 'QA'],
  ] as const)('on a %s page, "%s" finds %s', (locale, query, country) => {
    render(<Harness locale={locale} />);
    fireEvent.click(screen.getByRole('combobox', { name: /\+20$/ }));
    const search = screen.getByRole('combobox', { name: /Search countries|ابحث عن دولة/ });
    fireEvent.change(search, { target: { value: query } });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(screen.getByText(country, { selector: 'output' })).toBeInTheDocument();
  });
});
