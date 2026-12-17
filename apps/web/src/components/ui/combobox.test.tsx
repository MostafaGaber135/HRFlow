// Combobox: Arabic-friendly search, keyboard picking and the empty state with its action.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Combobox, filterOptions, searchable, type ComboboxOption } from './combobox';

afterEach(cleanup);

const DEPARTMENTS: ComboboxOption[] = [
  { value: 'eng', label: 'الهندسة', keywords: ['Engineering'] },
  { value: 'sales', label: 'المبيعات', keywords: ['Sales'] },
  { value: 'hr', label: 'الموارد البشرية', keywords: ['People'] },
];

describe('searching', () => {
  it('ignores case, accents, Arabic diacritics, tatweel and the letters typed interchangeably', () => {
    expect(searchable('  Café  Noir ')).toBe('cafe noir');
    expect(searchable('إدارةُ الأعمـال')).toBe('اداره الاعمال');
    expect(searchable('مستشفى')).toBe('مستشفي');
  });

  it('finds by label or keyword, in either language', () => {
    expect(filterOptions(DEPARTMENTS, 'هندسه').map((o) => o.value)).toEqual(['eng']);
    expect(filterOptions(DEPARTMENTS, 'sal').map((o) => o.value)).toEqual(['sales']);
    expect(filterOptions(DEPARTMENTS, '')).toHaveLength(3);
  });
});

function Harness({ options, onPick }: { options: ComboboxOption[]; onPick?: (v: string) => void }) {
  const [value, setValue] = useState('');
  return (
    <Combobox
      aria-label="Department"
      value={value}
      onValueChange={(next) => {
        setValue(next);
        onPick?.(next);
      }}
      options={options}
      placeholder="All departments"
      searchLabel="Search departments"
      emptyText={options.length ? 'No matches' : 'No departments yet'}
      emptyAction={<button type="button">Create department</button>}
    />
  );
}

describe('picking', () => {
  it('opens on click with the search box focused, and Enter picks the row the arrows reached', () => {
    const onPick = vi.fn();
    render(<Harness options={DEPARTMENTS} onPick={onPick} />);
    fireEvent.click(screen.getByRole('combobox', { name: 'Department' }));
    const search = screen.getByRole('combobox', { name: 'Search departments' });
    expect(search).toHaveFocus();
    expect(screen.getAllByRole('option')).toHaveLength(3);
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    expect(search).toHaveAttribute('aria-activedescendant', screen.getAllByRole('option')[1]?.id);
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(onPick).toHaveBeenCalledWith('sales');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Department' })).toHaveTextContent('المبيعات');
  });

  it('narrows as you type and wraps around with the arrows', () => {
    const onPick = vi.fn();
    render(<Harness options={DEPARTMENTS} onPick={onPick} />);
    fireEvent.click(screen.getByRole('combobox', { name: 'Department' }));
    const search = screen.getByRole('combobox', { name: 'Search departments' });
    fireEvent.change(search, { target: { value: 'people' } });
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['الموارد البشرية']);
    fireEvent.keyDown(search, { key: 'ArrowUp' });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(onPick).toHaveBeenCalledWith('hr');
  });

  it('says when nothing matches, without the create action', () => {
    render(<Harness options={DEPARTMENTS} />);
    fireEvent.click(screen.getByRole('combobox', { name: 'Department' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Search departments' }), {
      target: { value: 'zzz' },
    });
    expect(screen.getByRole('status')).toHaveTextContent('No matches');
    expect(screen.queryByRole('button', { name: 'Create department' })).not.toBeInTheDocument();
  });

  it('offers the action when the list itself is empty', () => {
    render(<Harness options={[]} />);
    fireEvent.click(screen.getByRole('combobox', { name: 'Department' }));
    expect(screen.getByRole('status')).toHaveTextContent('No departments yet');
    expect(screen.getByRole('button', { name: 'Create department' })).toBeInTheDocument();
  });
});
