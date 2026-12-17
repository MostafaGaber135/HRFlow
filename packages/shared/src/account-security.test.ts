import { describe, expect, it } from 'vitest';
import { describeDevice, signInAlertSchema, stepUpRequestSchema } from './account-security.js';

const AGENTS = {
  chromeWindows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  edgeWindows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  safariIphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  chromeIphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  firefoxMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.7; rv:133.0) Gecko/20100101 Firefox/133.0',
  samsungAndroid:
    'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
  safariMac:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
};

describe('describeDevice', () => {
  it.each([
    ['chromeWindows', 'Chrome', 'Windows', false],
    ['edgeWindows', 'Edge', 'Windows', false],
    ['safariIphone', 'Safari', 'iPhone', true],
    ['chromeIphone', 'Chrome', 'iPhone', true],
    ['firefoxMac', 'Firefox', 'macOS', false],
    ['samsungAndroid', 'Samsung Internet', 'Android', true],
    ['safariMac', 'Safari', 'macOS', false],
  ] as const)('reads %s', (agent, browser, system, phone) => {
    expect(describeDevice(AGENTS[agent])).toEqual({ browser, system, phone });
  });

  it('knows nothing about tools and empty descriptions', () => {
    const unknown = { browser: null, system: null, phone: false };
    expect(describeDevice('curl/8.4.0')).toEqual(unknown);
    expect(describeDevice(null)).toEqual(unknown);
    expect(describeDevice('')).toEqual(unknown);
  });
});

describe('step-up contracts', () => {
  it('names the change and needs the current password', () => {
    const valid = { action: 'sign_out_others', currentPassword: 'x' };
    expect(stepUpRequestSchema.safeParse(valid).success).toBe(true);
    expect(stepUpRequestSchema.safeParse({ ...valid, action: 'delete_company' }).success).toBe(
      false,
    );
    expect(stepUpRequestSchema.safeParse({ ...valid, currentPassword: '' }).success).toBe(false);
  });

  it('accepts only URL-safe alert tokens', () => {
    expect(signInAlertSchema.safeParse({ token: 'a'.repeat(43) }).success).toBe(true);
    expect(signInAlertSchema.safeParse({ token: `${'a'.repeat(40)}/..` }).success).toBe(false);
  });
});
