import { describe, expect, it } from 'vitest';
import { meetsPasswordRule, passwordStrength, unmetPasswordRules } from './password-rules.js';

describe('password rules', () => {
  it('names each rule a password misses', () => {
    expect(unmetPasswordRules('')).toEqual(['length', 'lowercase', 'uppercase', 'digit', 'symbol']);
    expect(unmetPasswordRules('abcdefgh')).toEqual(['uppercase', 'digit', 'symbol']);
    expect(unmetPasswordRules('Nile-2026')).toEqual([]);
  });

  it('does not count spaces at the ends towards the length, nor spaces as symbols', () => {
    expect(meetsPasswordRule('  Ab1!  ', 'length')).toBe(false);
    expect(meetsPasswordRule('Ab1 cdef', 'symbol')).toBe(false);
  });

  it('accepts letters and digits from other scripts', () => {
    expect(meetsPasswordRule('كلمة٣', 'digit')).toBe(true);
    expect(meetsPasswordRule('Ärger', 'uppercase')).toBe(true);
  });

  it('rates strength from the rules met and the length', () => {
    expect(passwordStrength('')).toBe('empty');
    expect(passwordStrength('abc')).toBe('weak');
    expect(passwordStrength('abcdefg1')).toBe('fair');
    expect(passwordStrength('Nile-2026')).toBe('good');
    expect(passwordStrength('Nile-2026-Cairo')).toBe('strong');
  });
});
