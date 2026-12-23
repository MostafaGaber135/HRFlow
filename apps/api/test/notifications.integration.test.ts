// The notification panel's API: order, names and links, reading, clearing, and that nobody reaches another
// person's notifications, in their own company or another one.
import type { NotificationList, UnreadCount } from '@hrflow/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Prisma } from '../src/generated/prisma/client.js';
import {
  addPerson,
  adminOf,
  createTestApp,
  signUpCompany,
  type SignedInCompany,
  type SignedInPerson,
  type TestApp,
} from './support/test-app.js';

const PATH = '/api/notifications';
const DEPARTMENT_INPUT = {
  phone: '',
  joinedOn: new Date().toISOString().slice(0, 10),
  active: true,
};

let testApp: TestApp;
let company: SignedInCompany;
let ahmed: SignedInPerson;
let sara: SignedInPerson;

const auth = (who: SignedInPerson): [string, string] => ['Authorization', `Bearer ${who.token}`];
const listOf = async (who: SignedInPerson) =>
  (
    (
      await testApp.http
        .get(PATH)
        .set(...auth(who))
        .expect(200)
    ).body as NotificationList
  ).items;
const unreadOf = async (who: SignedInPerson) =>
  ((await testApp.http.get(`${PATH}/unread-count`).set(...auth(who))).body as UnreadCount).unread;

function notify(
  recipientId: string,
  change: Partial<Prisma.NotificationUncheckedCreateInput> = {},
) {
  return testApp.prisma.notification.create({
    data: {
      companyId: company.session.user.company.id,
      recipientId,
      messageKey: 'attendance.checkInReminder',
      params: { deadline: '09:15' },
      ...change,
    },
  });
}

beforeAll(async () => {
  testApp = await createTestApp();
  company = await signUpCompany(testApp, { companyName: 'Notifications A' });
  ahmed = await addPerson(testApp, company, 'employee');
  sara = await addPerson(testApp, company, 'manager');
});

afterAll(async () => {
  await testApp.close();
});

describe('the panel', () => {
  it("lists the newest first with the actor's name, and hides keys the web app does not know", async () => {
    await notify(ahmed.id, { createdAt: new Date('2026-12-13T08:00:00Z') });
    await notify(ahmed.id, {
      messageKey: 'leave.commented',
      params: { actorId: sara.id, requestCode: 'R-1' },
      createdAt: new Date('2026-12-14T08:00:00Z'),
    });
    await notify(ahmed.id, { messageKey: 'unknown.key' });
    const items = await listOf(ahmed);
    expect(items.map((item) => item.messageKey)).toEqual([
      'leave.commented',
      'attendance.checkInReminder',
    ]);
    expect(items[0]).toMatchObject({
      actorName: { en: 'manager' },
      params: { requestCode: 'R-1' },
      read: false,
    });
    expect(items[0]?.params).not.toHaveProperty('actorId');
    expect(await unreadOf(ahmed)).toBe(2);
  });

  it("marks one or all as read, and clears only the caller's own", async () => {
    const [first] = await listOf(ahmed);
    await notify(sara.id);
    const read = (who: SignedInPerson) =>
      testApp.http.post(`${PATH}/${first?.id ?? ''}/read`).set(...auth(who));
    await read(ahmed).expect(204);
    expect(await unreadOf(ahmed)).toBe(1);
    await testApp.http
      .post(`${PATH}/read-all`)
      .set(...auth(ahmed))
      .expect(204);
    expect(await unreadOf(ahmed)).toBe(0);
    expect(await unreadOf(sara)).toBe(1);
    await testApp.http
      .delete(PATH)
      .set(...auth(ahmed))
      .expect(204);
    expect(await listOf(ahmed)).toEqual([]);
    expect(await listOf(sara)).toHaveLength(1);
  });

  it('clearing can be undone, also after a second click; only the last clear comes back', async () => {
    const person = await addPerson(testApp, company, 'employee');
    const clear = () =>
      testApp.http
        .delete(PATH)
        .set(...auth(person))
        .expect(204);
    const restore = (who: SignedInPerson) =>
      testApp.http
        .post(`${PATH}/restore`)
        .set(...auth(who))
        .expect(204);
    const first = await notify(person.id);
    await clear();
    const second = await notify(person.id);
    await clear();
    await clear();
    expect(await listOf(person)).toEqual([]);
    expect(await unreadOf(person)).toBe(0);
    await restore(sara);
    expect(await listOf(person)).toEqual([]);
    await restore(person);
    expect((await listOf(person)).map(({ id }) => id)).toEqual([second.id]);
    expect(await testApp.prisma.notification.count({ where: { id: first.id } })).toBe(0);
  });

  it('answers "not found" for another person\'s or company\'s notification', async () => {
    const { id } = await notify(sara.id);
    const stranger = adminOf(await signUpCompany(testApp, { companyName: 'Notifications B' }));
    for (const who of [ahmed, stranger])
      await testApp.http
        .post(`${PATH}/${id}/read`)
        .set(...auth(who))
        .expect(404);
    const row = await testApp.prisma.notification.findUniqueOrThrow({ where: { id } });
    expect(row.readAt).toBeNull();
    await testApp.http.get(PATH).expect(401);
  });
});

describe('new employees', () => {
  it("tells the other people who manage employees once, with the month's count", async () => {
    const own = await signUpCompany(testApp, { companyName: 'Notifications C' });
    const other = await addPerson(testApp, own, 'admin');
    const companyId = own.session.user.company.id;
    const department = await testApp.prisma.department.findFirstOrThrow({ where: { companyId } });
    const role = await testApp.prisma.role.findFirstOrThrow({
      where: { companyId, key: 'employee' },
    });
    for (const name of ['one', 'two'])
      await testApp.http
        .post('/api/employees')
        .set(...auth(adminOf(own)))
        .send({
          ...DEPARTMENT_INPUT,
          nameAr: name,
          nameEn: name,
          email: `${name}.${crypto.randomUUID()}@integration.test`,
          departmentId: department.id,
          roleId: role.id,
        })
        .expect(201);
    const items = await listOf(other);
    expect(items).toMatchObject([{ messageKey: 'employees.joined' }]);
    expect(items[0]?.params.count).toBeGreaterThanOrEqual(2);
    expect(await listOf(adminOf(own))).toEqual([]);
  });
});
