// `pnpm mail:test`: checks each step an account e-mail goes through (queue, a running API that takes mail from it,
// mail server), then sends a test message in each language, or with `--all` every kind of e-mail in both languages.
// Development only; they go to a made-up address.
import { LOCALES } from '@hrflow/shared';
import { Queue, QueueEvents } from 'bullmq';
import { config as loadDotenv } from 'dotenv';
import { Redis } from 'ioredis';
import { MailCheck } from '../src/mail/mail-check.js';
import { MailTransport } from '../src/mail/mail-transport.js';
import { MAIL_TYPES, mailContent } from '../src/mail/mail-copy.js';
import { mailFrame } from '../src/mail/mail-frame.js';
import { mailServerUrl } from '../src/mail/mail-guard.js';
import { renderMail } from '../src/mail/mail-layout.js';
import type { MailTask } from '../src/mail/mail-task.js';
import { MAIL_QUEUE_NAME, mailQueuePrefix } from '../src/mail/mail.queue.js';
import { hostOf } from '../src/common/connection-error.js';
import { mailSamples } from './mail-samples.js';
import { loadEnvironment, redisUrlOf, type Environment } from '../src/config/environment.js';

const RECIPIENT = 'mail-test@hrflow.local';
const WORKER_WAIT_MILLISECONDS = 5_000;
const REMOVE_WHEN_DONE = { removeOnComplete: true, removeOnFail: true } as const;

/** Queues a task without a recipient and waits until a running API has taken it; the task itself sends nothing. */
async function isQueueServed(environment: Environment): Promise<boolean> {
  const connection = { url: redisUrlOf(environment) };
  const prefix = mailQueuePrefix(environment);
  const queue = new Queue<MailTask>(MAIL_QUEUE_NAME, { connection, prefix });
  const events = new QueueEvents(MAIL_QUEUE_NAME, { connection, prefix });
  try {
    await events.waitUntilReady();
    const task = await queue.add('check', { kind: 'check' }, REMOVE_WHEN_DONE);
    try {
      await task.waitUntilFinished(events, WORKER_WAIT_MILLISECONDS);
      return true;
    } catch {
      await task.remove();
      return false;
    }
  } finally {
    await events.close();
    await queue.close();
  }
}

/** Every kind of e-mail with made-up values, as `pnpm mail:preview` shows them, but really sent. */
async function sendEveryMail(transport: MailTransport, environment: Environment): Promise<number> {
  for (const type of MAIL_TYPES)
    for (const locale of LOCALES) {
      const data = mailSamples(locale, environment.WEB_APP_URL)[type];
      const mail = renderMail(
        mailContent(type, locale, data),
        locale,
        mailFrame(environment, type),
      );
      await transport.send({ to: RECIPIENT, ...mail });
    }
  return MAIL_TYPES.length * LOCALES.length;
}

/** One real message per language, so logo, direction and plain text can be looked at too. */
async function sendTestMail(transport: MailTransport, environment: Environment): Promise<number> {
  const url = environment.WEB_APP_URL;
  for (const locale of LOCALES) {
    const person = locale === 'ar' ? 'رسالة اختبار' : 'test message';
    const data = { name: person, company: 'HRFlow', url };
    const mail = renderMail(mailContent('welcome', locale, data), locale, mailFrame(environment));
    await transport.send({ to: RECIPIENT, ...mail });
  }
  return LOCALES.length;
}

async function main(): Promise<void> {
  loadDotenv({ path: ['.env', '../../.env'], quiet: true });
  if (process.env.NODE_ENV === 'production')
    throw new Error('mail:test is a development tool and refuses to run in production.');
  const environment = loadEnvironment();
  if (environment.MAIL_MODE === 'off') throw new Error('MAIL_MODE is off: nothing can be sent.');
  const transport = new MailTransport(environment);
  const redis = new Redis(redisUrlOf(environment), { maxRetriesPerRequest: 2 });
  redis.on('error', () => undefined); // The check below reports it.
  try {
    const problems = await new MailCheck(environment, redis, transport).findProblems();
    if (problems.length > 0) throw new Error(problems.join('\n'));
    console.warn(`OK    queue: Redis at ${hostOf(redisUrlOf(environment))}`);
    console.warn(
      `OK    mail server: ${environment.MAIL_MODE} at ${hostOf(mailServerUrl(environment))}`,
    );
    const send = process.argv.includes('--all') ? sendEveryMail : sendTestMail;
    const count = await send(transport, environment);
    console.warn(
      `OK    ${String(count)} test mails (Arabic, English) sent to ${RECIPIENT}. With Mailpit: http://localhost:8025`,
    );
    if (!(await isQueueServed(environment)))
      throw new Error(
        'FAIL  no running API takes mail from the queue, so invites and resets wait. Start "pnpm dev" and check JOBS_ENABLED.',
      );
    console.warn('OK    a running API takes mail from the queue');
  } finally {
    redis.disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
