// Initials: letters (or digits) only, whatever a name starts with.
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Avatar, initialsOf } from './avatar';

describe('BUG-J5 initials', () => {
  it.each([
    ['Ahmed Mohamed', 'AM'],
    ['<Script> alert(1)', 'Sa'],
    ['"سارة" علي', 'سع'],
    ['- Mona - Ibrahim', 'MI'],
    ['7 Seas', '7S'],
    ['Cher', 'C'],
    ['<> ***', ''],
  ])('%s → %s', (name, initials) => {
    expect(initialsOf(name)).toBe(initials);
  });

  it('shows an icon when a name has no letter at all', () => {
    const { container } = render(<Avatar name="***" />);
    expect(container.querySelector('svg')).not.toBeNull();
  });
});
