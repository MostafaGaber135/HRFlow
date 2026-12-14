import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('App', () => {
  it('renders with the shared permission catalogue', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'HRFlow' })).toBeInTheDocument();
    expect(screen.getByTestId('permission-count')).toHaveTextContent('13');
  });
});
