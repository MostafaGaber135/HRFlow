// What the phone field stores for what is typed, and what it shows for a stored number.
import { describe, expect, it } from 'vitest';
import { phoneFormValue, phoneShownValue } from './phone-field';

describe('phone field values', () => {
  it('stores Egyptian numbers typed either way as E.164', () => {
    expect(phoneFormValue({ country: 'EG', text: '01000000001' })).toBe('+201000000001');
    expect(phoneFormValue({ country: 'EG', text: '+20 1000000001' })).toBe('+201000000001');
    expect(phoneFormValue({ country: 'SA', text: '0500000001' })).toBe('+966500000001');
  });

  it('keeps empty as empty and an invalid number as typed, so the schema refuses it', () => {
    expect(phoneFormValue({ country: 'EG', text: '  ' })).toBe('');
    expect(phoneFormValue({ country: 'EG', text: '0220000001' })).toBe('0220000001');
  });

  it('shows a stored number in its country, as typed at home', () => {
    expect(phoneShownValue('+966500000001')).toEqual({ country: 'SA', text: '050 000 0001' });
    expect(phoneShownValue('')).toEqual({ country: 'EG', text: '' });
    expect(phoneShownValue('old 123')).toEqual({ country: 'EG', text: 'old 123' });
  });
});
