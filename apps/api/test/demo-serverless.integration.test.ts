// The public demo on Vercel: no Redis, no timers, several processes at once, and a cron job that calls /api/demo/reset.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { EMPLOYEES } from '../src/demo/data/sample-data.js';
import { DemoResetService } from '../src/demo/demo-reset.service.js';
import { createTestApp, uniqueClientIp, type TestApp } from './support/test-app.js';

const CRON_SECRET = 'test-only-cron-secret-0123456789abcdef';
const demoDomain = `${crypto.randomUUID()}.demo.test`;
const right = `Bearer ${CRON_SECRET}`;

let first: TestApp;
let second: TestApp;

beforeAll(async () => {
  const environment = { DEMO_MODE: true, MAIL_MODE: 'off', REDIS_URL: undefined } as const;
  const options = { environment: { ...environment, CRON_SECRET }, demoDomain };
  first = await createTestApp(options);
  second = await createTestApp(options);
}, 60_000);

afterAll(async () => {
  await first.close();
  await second.close();
});

const reset = (app: TestApp, authorization?: string) => {
  const call = app.http.get('/api/demo/reset');
  return authorization === undefined ? call : call.set('Authorization', authorization);
};
const isReady = async (app: TestApp) =>
  ((await app.http.get('/api/demo').expect(200)).body as { ready: boolean }).ready;

describe('a demo without Redis', () => {
  it('is created once by visitors who arrive together at two servers, and shown only complete', async () => {
    expect(await Promise.all([first, second, first, second].map(isReady))).toEqual(
      Array.from({ length: 4 }, () => false),
    );
    await vi.waitFor(
      async () => {
        expect(await isReady(first)).toBe(true);
      },
      { timeout: 60_000, interval: 50 },
    );
    const session = await first.http
      .post('/api/demo/sign-in')
      .set('X-Forwarded-For', uniqueClientIp())
      .send({ role: 'owner' })
      .expect(200);
    const { accessToken, user } = session.body as {
      accessToken: string;
      user: { company: { id: string } };
    };
    first.trackCompany(user.company.id);
    // Payroll is written last: it is there from the first moment the demo says ready.
    const runs = await first.http
      .get('/api/payroll/runs')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect((runs.body as { runs: unknown[] }).runs).toHaveLength(2);
    // The second server has waited for the lock by now, and found the company.
    await second.app.get(DemoResetService).reset({ onlyIfMissing: true });
    const people = await first.prisma.user.findMany({
      where: { email: { endsWith: `@${demoDomain}` } },
      select: { companyId: true },
    });
    expect(people).toHaveLength(EMPLOYEES.length);
    expect(new Set(people.map(({ companyId }) => companyId)).size).toBe(1);
  }, 90_000);

  it('refuses a reset without the right secret', async () => {
    const run = vi.spyOn(first.app.get(DemoResetService), 'reset');
    for (const sent of [undefined, '', 'Bearer', 'Bearer wrong', CRON_SECRET, `${right}x`])
      await reset(first, sent).expect(401);
    expect(run).not.toHaveBeenCalled();
    run.mockRestore();
  });

  it('resets for the timer, twice at once too, and visitors never see it missing', async () => {
    const answers: boolean[] = [];
    let running = true;
    const both = Promise.all([reset(second, right).expect(200), reset(second, right).expect(200)]);
    const done = both.finally(() => {
      running = false;
    });
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- set from the callback above
    while (running) answers.push(await isReady(first));
    await done;
    expect(answers.length).toBeGreaterThan(0);
    expect(answers).not.toContain(false);
  }, 60_000);
});

describe('a server that is not the demo', () => {
  it('has no reset, whatever secret is sent', async () => {
    const normal = await createTestApp({ environment: { DEMO_MODE: false, CRON_SECRET } });
    const run = vi.spyOn(normal.app.get(DemoResetService), 'reset');
    try {
      await reset(normal, right).expect(404);
      await reset(normal).expect(404);
      expect(run).not.toHaveBeenCalled();
    } finally {
      await normal.close();
    }
  }, 30_000);
});
