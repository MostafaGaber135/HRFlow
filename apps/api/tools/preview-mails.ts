// `pnpm mail:preview`: writes every e-mail in Arabic and English to apps/api/mail-preview (HTML and plain text)
// with an index page, so they can be looked at without sending anything.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { LOCALES, type Locale } from '@hrflow/shared';
import { LOGO_PATH, mailFrame } from '../src/mail/mail-frame.js';
import { MAIL_TYPES, mailContent, type MailType } from '../src/mail/mail-copy.js';
import { escapeHtml, renderMail } from '../src/mail/mail-layout.js';
import { mailSamples } from './mail-samples.js';

const FOLDER = resolve('mail-preview');
const WEB_APP_URL = 'http://localhost:5173';

const LOGO_FILE = resolve('../web/public', `.${LOGO_PATH}`);
const SETTINGS = { WEB_APP_URL, APP_PUBLIC_URL: undefined, MAIL_REPLY_TO: 'support@example.test' };
const LOGO_URL = mailFrame(SETTINGS).logoUrl;

/** The preview opens from disk, so the logo is put into the page instead of loaded from the web app. */
const withLogo = (html: string) =>
  html.replaceAll(LOGO_URL, `data:image/png;base64,${readFileSync(LOGO_FILE).toString('base64')}`);

function write(type: MailType, locale: Locale): string {
  const mail = renderMail(
    mailContent(type, locale, mailSamples(locale, WEB_APP_URL)[type]),
    locale,
    mailFrame(SETTINGS, type),
  );
  const file = `${type}.${locale}`;
  writeFileSync(join(FOLDER, `${file}.html`), withLogo(mail.html));
  writeFileSync(join(FOLDER, `${file}.txt`), `Subject: ${mail.subject}\n\n${mail.text}\n`);
  return `<li dir="auto"><a href="${file}.html">${escapeHtml(mail.subject)}</a> <a href="${file}.txt">(text)</a></li>`;
}

rmSync(FOLDER, { recursive: true, force: true });
mkdirSync(FOLDER, { recursive: true });
const items = MAIL_TYPES.flatMap((type) => LOCALES.map((locale) => write(type, locale)));
writeFileSync(
  join(FOLDER, 'index.html'),
  `<!doctype html><meta charset="utf-8"><title>HRFlow mails</title><h1>HRFlow mails</h1><ul>${items.join('')}</ul>`,
);
process.stdout.write(`${String(items.length)} mails written. Open ${join(FOLDER, 'index.html')}\n`);
