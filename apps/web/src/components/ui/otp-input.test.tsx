import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createI18n } from '@/i18n';
import { digitsIn, EMPTY_CODE, OtpInput } from './otp-input';

afterEach(cleanup);

function Harness({ onComplete }: { onComplete: (code: string) => void }) {
  const [digits, setDigits] = useState(EMPTY_CODE);
  return (
    <I18nextProvider i18n={createI18n('ar')}>
      <OtpInput label="code" digits={digits} onDigitsChange={setDigits} onComplete={onComplete} />
    </I18nextProvider>
  );
}
function setup() {
  const onComplete = vi.fn();
  render(<Harness onComplete={onComplete} />);
  const boxes = screen.getAllByRole<HTMLInputElement>('textbox');
  const box = (index: number) => {
    const found = boxes[index];
    if (!found) throw new Error(`No box ${String(index)}`);
    return found;
  };
  return { onComplete, box, values: () => boxes.map((each) => each.value).join('|') };
}
const type = (element: HTMLElement, value: string) =>
  fireEvent.change(element, { target: { value } });

describe('OtpInput', () => {
  it('reads left to right in Arabic and names every box', () => {
    const { box } = setup();
    expect(screen.getByRole('group', { name: 'code' })).toHaveAttribute('dir', 'ltr');
    expect(box(0)).toHaveAttribute('autocomplete', 'one-time-code');
    expect(box(2)).toHaveAccessibleName('الرقم 3 من 6');
  });

  it('moves on while typing and reports the whole code once', () => {
    const { box, onComplete } = setup();
    ['4', '8', '2', '9', '1', '3'].forEach((digit, index) => {
      expect(onComplete).not.toHaveBeenCalled();
      type(box(index), digit);
      expect(document.activeElement).toBe(box(Math.min(index + 1, 5)));
    });
    expect(onComplete).toHaveBeenCalledExactlyOnceWith('482913');
  });

  it('accepts a pasted or auto-filled code, also with spaces and Arabic digits', () => {
    const { box, onComplete, values } = setup();
    fireEvent.paste(box(3), { clipboardData: { getData: () => ' ٤٨٢ ٩١٣ ' } });
    expect(values()).toBe('4|8|2|9|1|3');
    expect(onComplete).toHaveBeenCalledWith('482913');
  });

  it('ignores letters and replaces a digit that is typed over', () => {
    const { box, values } = setup();
    type(box(0), 'x');
    type(box(0), '4');
    type(box(0), '47');
    expect(values()).toBe('7|||||');
  });

  it('clears with Backspace, stepping back from an empty box', () => {
    const { box, values } = setup();
    type(box(0), '4');
    type(box(1), '8');
    fireEvent.keyDown(box(2), { key: 'Backspace' });
    expect(values()).toBe('4|||||');
    expect(document.activeElement).toBe(box(1));
    fireEvent.keyDown(box(1), { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(box(0));
  });

  it('turns Arabic and Persian digits into 0–9', () => {
    expect(digitsIn('١٢-۳۴ab5')).toBe('12345');
  });
});
