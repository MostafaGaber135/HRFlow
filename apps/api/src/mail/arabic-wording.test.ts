// Guards the Arabic e-mail fixes of phase 9b: verbs never agree with a name we cannot know the gender of,
// the admin is called by the role's name, and day counts read right after "لمدة".
import { describe, expect, it } from 'vitest';
import { mailSamples } from '../../tools/mail-samples.js';
import { MAIL_TYPES, mailContent } from './mail-copy.js';
import { formatDays } from './mail-format.js';
import { renderMail } from './mail-layout.js';

const texts = MAIL_TYPES.map((type) => {
  const content = mailContent(type, 'ar', mailSamples('ar', 'http://localhost:5173')[type]);
  return renderMail(content, 'ar', { logoUrl: 'https://hr.example.test/email/logo.png' }).text;
});

describe('Arabic e-mails', () => {
  it.each([
    ['"مدير النظام" instead of the role name "مدير الشركة"', /مدير النظام/],
    ['a feminine verb before the company name', /(دعتك|أضافتك) /],
    ['a masculine verb before the employee name', /أرسل [^ ]+ [^ ]+ طلب/],
  ])('have no %s', (_label, pattern) => {
    expect(texts.filter((text) => pattern.test(text))).toEqual([]);
  });

  it('say "لمدة يومين" for two days', () => {
    expect(formatDays(2, 'ar', true)).toBe('يومين');
    expect(formatDays(2, 'ar')).toBe('يومان');
    expect(formatDays(3, 'ar', true)).toBe('3 أيام');
  });
});
