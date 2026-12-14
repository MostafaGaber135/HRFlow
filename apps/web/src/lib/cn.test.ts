import { describe, expect, it } from 'vitest';
import { cn } from './cn';

describe('cn', () => {
  it('lets a later width override a token width', () => {
    expect(cn('w-sidebar', 'w-55')).toBe('w-55');
    expect(cn('w-sidebar', 'w-sidebar-rail')).toBe('w-sidebar-rail');
  });

  it('treats token text sizes as font sizes, not colors', () => {
    expect(cn('text-body text-ink', 'text-caption')).toBe('text-ink text-caption');
  });
});
