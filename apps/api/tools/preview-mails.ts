// `pnpm mail:preview`: writes every e-mail in Arabic and English to apps/api/mail-preview (HTML and plain text)
// with an index page, so they can be looked at without sending anything.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { LOCALES, type Locale } from '@hrflow/shared';
import { LOGO_CID, LOGO_PNG_BASE64 } from '../src/mail/logo.js';
import { MAIL_TYPES, mailContent, type MailType } from '../src/mail/mail-copy.js';
import { escapeHtml, renderMail } from '../src/mail/mail-layout.js';
import { mailSamples } from './mail-samples.js';

const FOLDER = resolve('mail-preview');
const WEB_APP_URL = 'http://localhost:5173';

/** Browsers cannot read a message's attachments, so the logo is put into the page. */
const withLogo = (html: string) =>
  html.replaceAll(`cid:${LOGO_CID}`, `data:image/png;base64,${LOGO_PNG_BASE64}`);

function write(type: MailType, locale: Locale): string {
  const mail = renderMail(
    mailContent(type, locale, mailSamples(locale, WEB_APP_URL)[type]),
    locale,
    'support@example.test',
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
