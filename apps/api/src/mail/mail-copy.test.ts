// Every e-mail in every language: one language only, right direction, visible code, safe links, a plain-text part.
import { LOCALES, type Locale } from '@hrflow/shared';
import { describe, expect, it } from 'vitest';
import { mailSamples, SAMPLE_CODE } from '../../tools/mail-samples.js';
import { MAIL_TYPES, mailContent, type MailType } from './mail-copy.js';
import { MailLinks } from './mail-links.js';
import { mailFrame, NOTIFICATION_MAIL_TYPES, type FrameEnvironment } from './mail-frame.js';
import { renderMail } from './mail-layout.js';

const BASE = 'https://hr.example.test';
const ARABIC = /[؀-ۿ]/;
const CODE_TYPES: readonly MailType[] = [
  'verification',
  'passwordReset',
  'emailChangeCode',
  'stepUpCode',
];
const cases = MAIL_TYPES.flatMap((type) => LOCALES.map((locale) => ({ type, locale })));
const FRAME = {};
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
    // Outside names, addresses, the brand and product names of browsers, systems and time zones, an Arabic
    // message has no English words.
    const words = mail.text.replace(
      /https?:\S+|\S+@\S+|HRFlow|LR-\d+|Chrome|Safari|Windows|iPhone|Africa\/Cairo/g,
      '',
    );
    if (locale === 'ar') expect(words).not.toMatch(/[A-Za-z]{2,}/);
  });

  it('has a preview line, the logo mark drawn without a picture and a plain-text part', () => {
    const { preheader, title } = mailContent(type, locale, mailSamples(locale, BASE)[type]);
    expect(preheader.length).toBeGreaterThan(10);
    expect(mail.html).toMatch(/bgcolor="#4338ca"[^>]*>&#10003;<\/td>/);
    expect(mail.html).toContain('>HRFlow</span>');
    expect(mail.text).toContain(title);
    expect(mail.text).not.toMatch(/<[a-z]/i);
  });

  it('uses no script, foreign link or picture', () => {
    expect(mail.html).not.toMatch(/<script|javascript:|<link|<img|url\(/i);
    for (const [, url] of mail.html.matchAll(/href="([^"]+)"/g))
      expect(new URL(url ?? '').origin).toBe(BASE);
  });

  it('links notification mails to their switches, and only those', () => {
    const withSettings = renderMail(
      mailContent(type, locale, mailSamples(locale, BASE)[type]),
      locale,
      mailFrame(
        { WEB_APP_URL: BASE, MAIL_LOGO_URL: undefined, MAIL_SUPPORT_ADDRESS: undefined },
        type,
      ),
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

describe('the frame settings', () => {
  const content = mailContent('welcome', 'en', mailSamples('en', BASE).welcome);
  const withSettings = (settings: Partial<FrameEnvironment>) =>
    renderMail(content, 'en', mailFrame({ WEB_APP_URL: BASE, ...settings }));

  it('shows a configured PNG instead of the drawn mark, with the product name as its text', () => {
    const logo = 'https://cdn.example.test/hrflow.png';
    const { html } = withSettings({ MAIL_LOGO_URL: logo });
    expect([...html.matchAll(/<img[^>]*>/g)].map(([tag]) => tag)).toEqual([
      expect.stringContaining(`src="${logo}"`),
    ]);
    expect(html).toContain('alt="HRFlow"');
    expect(html).not.toContain('&#10003;');
  });

  it('names the help address in the footer, and leaves the line out without one', () => {
    const helped = withSettings({ MAIL_SUPPORT_ADDRESS: 'help@example.test' });
    expect(helped.html).toContain('Need help? Write to help@example.test');
    expect(helped.text).toContain('Need help? Write to help@example.test');
    const silent = withSettings({});
    expect(`${silent.html}${silent.text}`).not.toMatch(/Need help/);
    const arabic = renderMail(
      mailContent('welcome', 'ar', mailSamples('ar', BASE).welcome),
      'ar',
      mailFrame({ WEB_APP_URL: BASE }),
    );
    expect(arabic.text).not.toContain('للمساعدة');
  });

  it.each([
    ['en', /please don't reply/, /You can reply to it/],
    ['ar', /من فضلك لا ترد عليها/, /يمكنك الرد عليها/],
  ] as const)('BUG-I2 the %s footer says what replying does', (locale, closed, open) => {
    const sample = mailContent('welcome', locale, mailSamples(locale, BASE).welcome);
    const footer = (MAIL_REPLY_TO?: string) =>
      renderMail(sample, locale, mailFrame({ WEB_APP_URL: BASE, MAIL_REPLY_TO }));
    for (const part of ['text', 'html'] as const) {
      expect(footer()[part].replace(/&#39;/g, "'")).toMatch(closed);
      expect(footer('replies@example.test')[part]).toMatch(open);
      expect(footer('replies@example.test')[part]).not.toContain('replies@example.test');
    }
  });
});

describe('the address-changed notice', () => {
  const notice = (locale: Locale, isAdmin: boolean) =>
    renderMail(
      mailContent('emailChanged', locale, { ...mailSamples(locale, BASE).emailChanged, isAdmin }),
      locale,
      FRAME,
    ).text;

  it('sends an admin to a password reset, not to themselves', () => {
    expect(notice('en', true)).toContain("If this wasn't you, reset your password now");
    expect(notice('en', true)).not.toMatch(/company admin/);
    expect(notice('ar', true)).toContain('فأعد تعيين كلمة مرورك الآن');
    expect(notice('ar', true)).not.toContain('مدير الشركة');
  });

  it('sends everybody else to their company admin', () => {
    expect(notice('en', false)).toContain('contact your company admin');
    expect(notice('ar', false)).toContain('فتواصل مع مدير الشركة');
  });
});
