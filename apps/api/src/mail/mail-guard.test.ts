import { describe, expect, it } from 'vitest';
import { EMAIL_DOMAIN } from '../demo/data/sample-data.js';
import {
  isDemoAddress,
  isRefusedRecipient,
  mailServerUrl,
  SAMPLE_COMPANY_DOMAIN,
} from './mail-guard.js';

describe('the demo address guard', () => {
  it('knows reserved, test and sample domains, and nothing else', () => {
    for (const address of [
      'a@example.com',
      'a@EXAMPLE.org',
      'a@test.com',
      'a@hrflow.local',
      'a@e2e.test',
      'a@shop.example',
      'a@nile-tech.example',
    ])
      expect(isDemoAddress(address), address).toBe(true);
    for (const address of ['a@gmail.com', 'a@company.com.eg', 'a@examples.com', 'a@latest.com'])
      expect(isDemoAddress(address), address).toBe(false);
  });

  it('keeps the seed’s domain on the list', () => {
    expect(SAMPLE_COMPANY_DOMAIN).toBe(EMAIL_DOMAIN);
  });

  it('refuses only during real delivery outside production', () => {
    const address = 'a@example.com';
    expect(
      isRefusedRecipient(address, { NODE_ENV: 'development', MAIL_MODE: 'smtp', DEMO_MODE: false }),
    ).toBe(true);
    expect(
      isRefusedRecipient(address, { NODE_ENV: 'test', MAIL_MODE: 'smtp', DEMO_MODE: false }),
    ).toBe(true);
    expect(
      isRefusedRecipient(address, {
        NODE_ENV: 'development',
        MAIL_MODE: 'mailpit',
        DEMO_MODE: false,
      }),
    ).toBe(false);
    expect(
      isRefusedRecipient(address, { NODE_ENV: 'production', MAIL_MODE: 'smtp', DEMO_MODE: false }),
    ).toBe(false);
  });

  it('9d-C6 sends nothing to the shared accounts while the demo is on, in any mode', () => {
    for (const MAIL_MODE of ['mailpit', 'smtp'] as const) {
      const mode = { NODE_ENV: 'production', MAIL_MODE, DEMO_MODE: true } as const;
      expect(isRefusedRecipient(`hoda.fathy@${EMAIL_DOMAIN}`, mode)).toBe(true);
      expect(isRefusedRecipient('someone@company.eg', mode)).toBe(false);
    }
  });

  it('uses Mailpit unless real delivery is on', () => {
    const urls = {
      MAILPIT_SMTP_URL: 'smtp://localhost:1025',
      SMTP_URL: 'smtps://mail.example.com',
    };
    expect(mailServerUrl({ ...urls, MAIL_MODE: 'mailpit' })).toBe(urls.MAILPIT_SMTP_URL);
    expect(mailServerUrl({ ...urls, MAIL_MODE: 'smtp' })).toBe(urls.SMTP_URL);
  });
});
