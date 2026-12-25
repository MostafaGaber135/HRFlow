// The public demo as it runs on a free host: an empty database at first, and no mail server (MAIL_MODE=off).
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { DemoPreparationService } from '../src/demo/demo-preparation.service.js';
import { MailQueue } from '../src/mail/mail.queue.js';
import { createTestApp, signUpInput, uniqueClientIp, type TestApp } from './support/test-app.js';

let testApp: TestApp;

beforeAll(async () => {
  testApp = await createTestApp({
    environment: { DEMO_MODE: true, MAIL_MODE: 'off' },
    demoDomain: `${crypto.randomUUID()}.demo.test`,
  });
}, 60_000);

afterAll(async () => {
  await testApp.close();
});

const signIn = () =>
  testApp.http
    .post('/api/demo/sign-in')
    .set('X-Forwarded-For', uniqueClientIp())
    .send({ role: 'owner' });

describe('a demo without e-mail', () => {
  it('refuses sign-up, codes, password reset and invites, whatever is sent', async () => {
    const challengeId = crypto.randomUUID();
    const calls: [string, object][] = [
      ['sign-up', signUpInput()],
      ['verify-email', { challengeId, code: '123456' }],
      ['resend-code', { challengeId }],
      ['code-mail', { challengeId }],
      ['not-me', { token: 'x' }],
      ['password/forgot', { email: 'someone@integration.test' }],
      ['password/verify', { challengeId, code: '123456' }],
      ['password/reset', { token: 'x', password: 'Another-passw0rd-1' }],
      ['password/invite', { token: 'x' }],
      ['password/invite/code', { token: 'x' }],
      ['password/forgot', {}],
    ];
    for (const [path, body] of calls) {
      const answer = await testApp.http
        .post(`/api/auth/${path}`)
        .set('X-Forwarded-For', uniqueClientIp())
        .send(body);
      expect(answer.status, path).toBe(403);
      expect(JSON.stringify(answer.body), path).toContain('DEMO_READ_ONLY');
    }
  });

  it('queues nothing', async () => {
    const mails = testApp.app.get(MailQueue);
    const task = { kind: 'otp', challengeId: crypto.randomUUID() } as const;
    await mails.add(task);
    await mails.addQuietly([task]);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(testApp.outbox).toEqual([]);
  });

  it('is healthy but not ready on an empty database, and ready once the company is there', async () => {
    const status = (ready: boolean) => ({ enabled: true, ready, accountMail: false });
    await testApp.http.get('/api/health').expect(200, { status: 'ok', database: 'up' });
    await testApp.http.get('/api/demo').expect(200, status(false));
    await signIn().expect(404);

    const preparing = testApp.app.get(DemoPreparationService).prepare();
    // Half of a company is never announced: whenever it says ready, everything can be used.
    await vi.waitFor(
      async () => {
        await testApp.http.get('/api/demo').expect(200, status(true));
      },
      { timeout: 60_000, interval: 50 },
    );
    const session = (await signIn().expect(200)).body as {
      accessToken: string;
      user: { company: { id: string } };
    };
    testApp.trackCompany(session.user.company.id);
    const auth = { Authorization: `Bearer ${session.accessToken}` };
    const runs = await testApp.http.get('/api/payroll/runs').set(auth).expect(200);
    expect((runs.body as { runs: { status: string }[] }).runs.map((run) => run.status)).toEqual([
      ...['approved', 'approved'],
    ]);
    await preparing;
  }, 90_000);
});
