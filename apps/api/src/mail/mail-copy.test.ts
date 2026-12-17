// Every e-mail in every language: one language only, right direction, visible code, safe links, a plain-text part.
import { LOCALES, type Locale } from '@hrflow/shared';
import { describe, expect, it } from 'vitest';
import { mailSamples, SAMPLE_CODE } from '../../tools/mail-samples.js';
import { MAIL_TYPES, mailContent, type MailType } from './mail-copy.js';
import { MailLinks } from './mail-links.js';
import { mailFrame, NOTIFICATION_MAIL_TYPES } from './mail-frame.js';
import { renderMail } from './mail-layout.js';

const BASE = 'https://hr.example.test';
const ARABIC = /[؀-ۿ]/;
const CODE_TYPES: readonly MailType[] = ['verification', 'passwordReset', 'emailChangeCode'];
const cases = MAIL_TYPES.flatMap((type) => LOCALES.map((locale) => ({ type, locale })));
const FRAME = { logoUrl: `${BASE}/email/logo.png` };
const render = (type: MailType, locale: Locale) =>
  renderMail(mailContent(type, locale, mailSamples(locale, BASE)[type]), locale, FRAME);

describe.each(cases)('$type in $locale', ({ type, locale }) => {
  const mail = render(type, locale);

  it('is complete and in one language and direction', () => {
    const everything = `${mail.subject}${mail.text}${mail.html}`;
    expect(everything).not.toMatch(/undefined|null|\[object|NaN|\{\{/);
    expect(mail.html).toContain(`<html lang="${locale}" dir="${locale === 'ar' ? 'rtl' : 'ltr'}">`);
    expect(ARABIC.test(mail.subject)).toBe(locale === 'ar');
    if (locale === 'en') expect(everything).not.toMatch(ARABIC);
    // Outside names, addresses and the brand, an Arabic message has no English words.
    const words = mail.text.replace(/https?:\S+|\S+@\S+|HRFlow|LR-\d+/g, '');
    if (locale === 'ar') expect(words).not.toMatch(/[A-Za-z]{2,}/);
  });

  it('has a preview line, a logo with alt text and a plain-text part', () => {
    const { preheader, title } = mailContent(type, locale, mailSamples(locale, BASE)[type]);
    expect(preheader.length).toBeGreaterThan(10);
    expect(mail.html).toContain('alt="HRFlow"');
    expect(mail.text).toContain(title);
    expect(mail.text).not.toMatch(/<[a-z]/i);
  });

  it('uses no script or foreign link, and no picture but the logo from the configured address', () => {
    expect(mail.html).not.toMatch(/<script|javascript:|<link/i);
    expect([...mail.html.matchAll(/src="([^"]+)"/g)].map(([, src]) => src)).toEqual([
      FRAME.logoUrl,
    ]);
    for (const [, url] of mail.html.matchAll(/href="([^"]+)"/g))
      expect(new URL(url ?? '').origin).toBe(BASE);
  });

  it('links notification mails to their switches, and only those', () => {
    const withSettings = renderMail(
      mailContent(type, locale, mailSamples(locale, BASE)[type]),
      locale,
      mailFrame({ WEB_APP_URL: BASE, APP_PUBLIC_URL: undefined, MAIL_REPLY_TO: undefined }, type),
    );
    const link = `${BASE}/profile#notifications`;
    const expected = NOTIFICATION_MAIL_TYPES.has(type);
    expect(withSettings.html.includes(`href="${link}"`)).toBe(expected);
    expect(withSettings.text.includes(link)).toBe(expected);
  });

  it('shows a code left to right in both parts, or none at all', () => {
    const shown = /dir="ltr"[^>]*letter-spacing[^>]*>(\d{6})</.exec(mail.html)?.[1];
    const expected = CODE_TYPES.includes(type) ? SAMPLE_CODE : undefined;
    expect(shown).toBe(expected);
    expect(/^\d{6}$/m.exec(mail.text)?.[0]).toBe(expected);
  });
});

it('escapes names that contain markup', () => {
  const name = '<img src=x onerror=alert(1)>';
  const mail = renderMail(
    mailContent('verification', 'en', { name, code: SAMPLE_CODE }),
    'en',
    FRAME,
  );
  expect(mail.html).not.toContain('<img src=x');
  expect(mail.html).toContain('&lt;img src=x');
});

it('builds links from the configured address only and keeps e-mail addresses out of the request', () => {
  const url = new URL(new MailLinks(BASE).pageFor('/forgot-password', 'a+b@example.test'));
  expect(url.origin).toBe(BASE);
  expect(url.search).toBe('');
  expect(decodeURIComponent(url.hash.slice(1))).toBe('a+b@example.test');
});
