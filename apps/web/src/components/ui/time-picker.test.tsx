// TimePicker: the same 12-hour text in the field and the list, typing, and choosing with the keyboard.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/app/providers/locale-provider';
import { minuteChoices, TimePicker } from './time-picker';

afterEach(cleanup);

function Harness({
  locale = 'en',
  start = '09:00',
  onChange,
}: {
  locale?: 'ar' | 'en';
  start?: string;
  onChange?: (v: string) => void;
}) {
  const [value, setValue] = useState(start);
  return (
    <LocaleProvider initialLocale={locale}>
      <TimePicker
        label="Start time"
        value={value}
        onChange={(next) => {
          setValue(next);
          onChange?.(next);
        }}
      />
    </LocaleProvider>
  );
}

const field = () => screen.getByRole('textbox', { name: 'Start time' });

it('writes the time with AM/PM, or ص/م in Arabic', () => {
  render(<Harness start="17:05" />);
  expect(field()).toHaveValue('05:05 PM');
  cleanup();
  render(<Harness locale="ar" start="09:30" />);
  expect(field()).toHaveValue('09:30 ص');
});

it('reads a typed time when the field is left, and puts back what it cannot read', () => {
  const onChange = vi.fn();
  render(<Harness onChange={onChange} />);
  fireEvent.change(field(), { target: { value: '5:30 pm' } });
  fireEvent.blur(field());
  expect(onChange).toHaveBeenLastCalledWith('17:30');
  expect(field()).toHaveValue('05:30 PM');
  fireEvent.change(field(), { target: { value: 'later' } });
  fireEvent.keyDown(field(), { key: 'Enter' });
  expect(field()).toHaveValue('05:30 PM');
  expect(onChange).toHaveBeenCalledTimes(1);
});

it('opens hour, minute and AM/PM columns; the arrows change the time and Enter closes', () => {
  const onChange = vi.fn();
  render(<Harness onChange={onChange} />);
  fireEvent.click(screen.getByRole('button', { name: 'Choose time: Start time' }));
  const [hours, minutes, halves] = screen.getAllByRole('listbox');
  expect(hours).toHaveFocus();
  expect(minutes?.querySelectorAll('[role="option"]')).toHaveLength(12);
  expect(halves).toHaveTextContent('AMPM');
  fireEvent.keyDown(hours as HTMLElement, { key: 'ArrowDown' });
  expect(onChange).toHaveBeenLastCalledWith('10:00');
  fireEvent.click(screen.getByRole('option', { name: '45' }));
  expect(onChange).toHaveBeenLastCalledWith('10:45');
  fireEvent.click(screen.getByRole('option', { name: 'PM' }));
  expect(onChange).toHaveBeenLastCalledWith('22:45');
  expect(field()).toHaveValue('10:45 PM');
  fireEvent.keyDown(screen.getAllByRole('listbox')[2] as HTMLElement, { key: 'Enter' });
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
});

it('opens with Alt+Down from the field, in Arabic with ص/م', () => {
  render(<Harness locale="ar" />);
  fireEvent.keyDown(screen.getByRole('textbox', { name: 'Start time' }), {
    key: 'ArrowDown',
    altKey: true,
  });
  expect(screen.getAllByRole('listbox')[2]).toHaveTextContent('صم');
});

it('keeps a typed minute between the steps', () => {
  expect(minuteChoices(10)).toHaveLength(12);
  expect(minuteChoices(7)).toEqual([0, 5, 7, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]);
});
