// Notification e-mails: the right person, in the language they saved (not the sender's), and only where they left
// the switch on. The in-app list follows its own switch.
import type { NotificationPreferences, OtpChallenge } from '@hrflow/shared';
import { DEFAULT_NOTIFICATION_PREFERENCES } from '@hrflow/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MonthlyReportJob } from '../src/jobs/monthly-report.job.js';
import { runWithRequestContext } from '../src/tenancy/request-context.js';
import {
  addPerson,
  createTestApp,
  mailTo,
  signUpCompany,
  uniqueClientIp,
  type SignedInCompany,
  type TestApp,
} from './support/test-app.js';

let testApp: TestApp;
let company: SignedInCompany;
let employee: Awaited<ReturnType<typeof addPerson>>;

beforeAll(async () => {
  testApp = await createTestApp();
});
beforeEach(async () => {
  company = await signUpCompany(testApp, { locale: 'ar' });
  employee = await addPerson(testApp, company, 'employee');
  await testApp.prisma.user.update({ where: { id: employee.id }, data: { locale: 'en' } });
});
afterAll(async () => {
  await testApp.close();
});

const as = (token: string) => ({ Authorization: `Bearer ${token}` });
const admin = () => as(company.session.accessToken);
const emailOf = async (id: string) =>
  (await testApp.prisma.user.findUniqueOrThrow({ where: { id } })).email;
const setPreferences = (headers: object, change: Partial<NotificationPreferences>) =>
  testApp.http
    .patch('/api/me/preferences')
    .set(headers as Record<string, string>)
    .send({ notifications: { ...DEFAULT_NOTIFICATION_PREFERENCES, ...change } })
    .expect(204);

async function submitLeave(): Promise<string> {
  const response = await testApp.http
    .post('/api/leave/requests')
    .set(as(employee.token))
    .field('type', 'annual')
    .field('from', '2027-03-01')
    .field('to', '2027-03-02')
    .field('reason', 'Family visit')
    .field('intent', 'submit');
  expect([response.status, response.body]).toEqual([201, expect.anything()]);
  return (response.body as { id: string }).id;
}
/** Everything queued before has been handled once this later mail arrives. */
async function queueDrained(): Promise<void> {
  await signUpCompany(testApp);
}

describe('leave mails', () => {
  it('tell the approver in their language, then the employee in theirs', async () => {
    const id = await submitLeave();
    const toApprover = await mailTo(testApp, company.email, /طلب إجازة/);
    expect(toApprover.html).toContain('dir="rtl"');
    expect(toApprover.text).toContain(`/approvals/${id}`);
    await testApp.http.post(`/api/leave/approvals/${id}/approve`).set(admin()).send({});
    const decision = await mailTo(testApp, await emailOf(employee.id), /approved/i);
    expect(decision.html).toContain('dir="ltr"');
    expect(decision.text).toContain(`/requests/${id}`);
  });

  it('stay away when e-mail is off, and leave the list when in-app is off', async () => {
    await setPreferences(admin(), { leaveSubmitted: { inApp: false, email: false } });
    await submitLeave();
    await queueDrained();
    expect(
      testApp.outbox.filter(({ to, text }) => to === company.email && text.includes('/approvals/')),
    ).toEqual([]);
    const list = await testApp.http.get('/api/notifications').set(admin()).expect(200);
    expect(JSON.stringify(list.body)).not.toContain('leave.submitted');
  });
});

it('sends the monthly report mail to its readers only', async () => {
  const { id: companyId } = company.session.user.company;
  const created = new Date('2026-10-01T08:00:00Z');
  await testApp.prisma.company.update({ where: { id: companyId }, data: { createdAt: created } });
  await runWithRequestContext({ companyId }, () => testApp.app.get(MonthlyReportJob).run());
  const mail = await mailTo(testApp, company.email, /\/reports/);
  expect(mail.html).toContain('dir="rtl"');
  await queueDrained();
  const address = await emailOf(employee.id);
  const reports = ({ to, text }: { to: string; text: string }) =>
    to === address && text.includes('/reports');
  expect(testApp.outbox.filter(reports)).toEqual([]);
});

it('falls back to the company’s language when the person saved none', async () => {
  await testApp.prisma.user.updateMany({ where: { email: company.email }, data: { locale: null } });
  const { id } = company.session.user.company;
  await testApp.prisma.company.update({ where: { id }, data: { defaultLocale: 'en' } });
  const ask = await testApp.http
    .post('/api/auth/password/forgot')
    .set('X-Forwarded-For', uniqueClientIp())
    .set('Accept-Language', 'fr-FR,fr;q=0.9')
    .send({ email: company.email })
    .expect(202);
  expect((ask.body as OtpChallenge).challengeId).toBeTruthy();
  expect(
    (await mailTo(testApp, company.email, /password reset|reset your password/i)).html,
  ).toContain('dir="ltr"');
});
