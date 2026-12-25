// `pnpm mail:send-test <address>`: sends one test e-mail per language to an address you choose, through the
// configured mode (Mailpit, or the real provider when MAIL_MODE=smtp), after you answer "y" in the terminal.
import { createInterface } from 'node:readline/promises';
import { LOCALES } from '@hrflow/shared';
import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';
import { hostOf } from '../src/common/connection-error.js';
import { loadEnvironment, type Environment } from '../src/config/environment.js';
import { mailContent } from '../src/mail/mail-copy.js';
import { mailFrame } from '../src/mail/mail-frame.js';
import { isRefusedRecipient, mailServerUrl } from '../src/mail/mail-guard.js';
import { renderMail } from '../src/mail/mail-layout.js';
import { MailTransport } from '../src/mail/mail-transport.js';

/** What will happen, without the server's user name or password. */
function describePlan(address: string, environment: Environment): string {
  const where = `${environment.MAIL_MODE} at ${hostOf(mailServerUrl(environment))}`;
  const from = `${environment.MAIL_FROM_NAME} <${environment.MAIL_FROM_ADDRESS}>`;
  const real = environment.MAIL_MODE === 'smtp' ? 'REAL e-mails' : 'e-mails (caught by Mailpit)';
  return `Send ${String(LOCALES.length)} test ${real} (Arabic, English) to ${address}\n  from ${from} via ${where}?`;
}

/** Only an explicit "y" or "yes" sends; anything else, an empty answer or no terminal, does not. */
async function confirmed(question: string): Promise<boolean> {
  if (!process.stdin.isTTY) return false;
  const terminal = createInterface({ input: process.stdin, output: process.stderr });
  try {
    const answer = await terminal.question(`${question} [y/N] `);
    return /^y(es)?$/i.test(answer.trim());
  } finally {
    terminal.close();
  }
}

async function sendTo(address: string, environment: Environment): Promise<void> {
  const transport = new MailTransport(environment);
  for (const locale of LOCALES) {
    const name = locale === 'ar' ? 'رسالة اختبار' : 'test message';
    const data = { name, company: environment.MAIL_FROM_NAME, url: environment.WEB_APP_URL };
    const mail = renderMail(mailContent('welcome', locale, data), locale, mailFrame(environment));
    await transport.send({ to: address, ...mail });
  }
}

async function main(): Promise<void> {
  loadDotenv({ path: ['.env', '../../.env'], quiet: true });
  const parsed = z.email().safeParse(process.argv[2]);
  if (!parsed.success) throw new Error('Usage: pnpm mail:send-test <address>');
  const environment = loadEnvironment();
  if (environment.MAIL_MODE === 'off') throw new Error('MAIL_MODE is off: nothing can be sent.');
  if (isRefusedRecipient(parsed.data, environment))
    throw new Error('That is a demo or test domain; real delivery refuses it outside production.');
  if (!(await confirmed(describePlan(parsed.data, environment)))) {
    console.warn('Nothing was sent.');
    return;
  }
  await sendTo(parsed.data, environment);
  console.warn(`OK    ${String(LOCALES.length)} test mails handed to the mail server.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
