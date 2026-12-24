// The demo company itself: finding it by its 13 accounts, and creating it with settings and people but no daily data
// (refresh-steps.ts writes that).
import {
  createBalances,
  createCompany,
  createDepartments,
  createHolidays,
  createLeaveTypes,
  createRoles,
  createUsers,
  writeJobTitles,
  type ContentLanguage,
  type IdMap,
  type Transaction,
} from './seed-steps.js';
import { EMAIL_DOMAIN, EMPLOYEES } from './sample-data.js';

export interface DemoCompany {
  companyId: string;
  userIds: IdMap;
}

export async function findDemoCompany(
  tx: Transaction,
  domain: string = EMAIL_DOMAIN,
): Promise<DemoCompany | undefined> {
  const users = await tx.user.findMany({
    where: { email: { in: EMPLOYEES.map((person) => `${person.emailLocalPart}@${domain}`) } },
    select: { id: true, email: true, companyId: true },
  });
  const [first] = users;
  if (!first || users.length < EMPLOYEES.length) return undefined;
  const idByEmail = new Map(users.map((user) => [user.email, user.id]));
  return {
    companyId: first.companyId,
    userIds: new Map(
      EMPLOYEES.map((person) => [
        person.key,
        idByEmail.get(`${person.emailLocalPart}@${domain}`) ?? '',
      ]),
    ),
  };
}

export interface NewDemoCompany extends DemoCompany {
  leaveTypeIds: IdMap;
}

export async function createDemoCompany(
  tx: Transaction,
  {
    passwordHash,
    domain = EMAIL_DOMAIN,
    language = 'ar',
  }: { passwordHash: string; domain?: string; language?: ContentLanguage },
): Promise<NewDemoCompany> {
  const companyId = await createCompany(tx);
  const departmentIds = await createDepartments(tx, companyId);
  const roleIds = await createRoles(tx, companyId);
  const leaveTypeIds = await createLeaveTypes(tx, companyId);
  await createHolidays(tx, companyId);
  const references = { companyId, passwordHash, domain, departmentIds, roleIds };
  const userIds = await createUsers(tx, references);
  await writeJobTitles(tx, userIds, language);
  await createBalances(tx, companyId, userIds, leaveTypeIds);
  return { companyId, userIds, leaveTypeIds };
}
