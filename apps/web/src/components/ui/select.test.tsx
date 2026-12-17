// Select: the keyboard opens it, the arrows move, Enter picks; the chosen label shows in the field.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { Select } from './select';

afterEach(cleanup);

const STATUSES = [
  { value: 'all', label: 'All' },
  { value: 'present', label: 'Present' },
  { value: 'late', label: 'Late' },
];

function Harness({ onPick, disabled }: { onPick?: (v: string) => void; disabled?: boolean }) {
  const [value, setValue] = useState('all');
  return (
    <Select
      aria-label="Status"
      value={value}
      disabled={disabled}
      options={STATUSES}
      onValueChange={(next) => {
        setValue(next);
        onPick?.(next);
      }}
    />
  );
}

it('opens from the keyboard and picks with Enter', () => {
  const onPick = vi.fn();
  render(<Harness onPick={onPick} />);
  const field = screen.getByRole('combobox', { name: 'Status' });
  expect(field).toHaveTextContent('All');
  fireEvent.keyDown(field, { key: 'ArrowDown' });
  expect(screen.getByRole('listbox')).toBeInTheDocument();
  expect(screen.getAllByRole('option')).toHaveLength(3);
  const late = screen.getByRole('option', { name: 'Late' });
  late.focus();
  fireEvent.keyDown(late, { key: 'Enter' });
  expect(onPick).toHaveBeenCalledWith('late');
  expect(screen.getByRole('combobox', { name: 'Status' })).toHaveTextContent('Late');
});

it('does not open when disabled', () => {
  render(<Harness disabled />);
  const field = screen.getByRole('combobox', { name: 'Status' });
  expect(field).toBeDisabled();
  fireEvent.keyDown(field, { key: 'ArrowDown' });
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
});
