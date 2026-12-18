# Leave migration to Labour Law 14 of 2025: what changes, and how to roll back

Migration `20261218100000_leave_law_14` moves leave from fixed yearly allowances to the rules engine based on Labour
Law 14 of 2025. The engine is **pending legal review**: see [LEAVE-LAW.md](LEAVE-LAW.md) for each rule, its article
and the open questions. The engine covers private-sector employees only.

Read this before running the migration on a database that holds real data.

## What the migration does

| Area              | Before                                                         | After                                                                                                                                                                                                                              |
| ----------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Company policy    | `carryOverEnabled`, `carryOverMaxDays` on `Company`            | `Company.leavePolicy` (JSON), `leaveBaselineVersion`, `leaveAccountStartYear`. Annual days = the larger of 21 and the old annual allowance; casual days a year = the larger of 7 and the old casual allowance. Nothing is lowered. |
| Leave types       | 4 types with `yearlyAllowance`, `isPaid`, `requiresAttachment` | 8 types. The 4 old rows keep their ids, so every request keeps its type. What a type does now comes from `LEAVE_CATALOGUE` in `packages/shared`.                                                                                   |
| Type names        | "سنوية / Annual" and similar                                   | Full names ("إجازة سنوية / Annual leave"), only where the company never renamed them.                                                                                                                                              |
| Balances          | `LeaveBalance` rows per type and year                          | **Unchanged.** An annual row's `allowanceDays` from before the switch acts as a floor (acquired rights, Promulgation Art. 4): the account never gives that year less than it already had. New rows get `allowanceDays = 0`.        |
| Carry-over        | A nightly job carried up to N days into January                | Removed. Unused annual days stay usable for 3 leave years (Art. 125); older days show as "to settle", they are not deleted. The job's Redis timer is removed when the API starts.                                                  |
| Casual leave      | Its own balance                                                | Charged to the annual account from the switch on (Art. 128). Old casual rows stay as they were.                                                                                                                                    |
| Sensitive details | none                                                           | 5 nullable columns on `User` (below). Empty for everyone.                                                                                                                                                                          |
| Adjustments       | none                                                           | New table `LeaveAdjustment`.                                                                                                                                                                                                       |
| Permissions       | 13 keys                                                        | `pp.sens` added after `pp.roles`; `rp.view`, `rp.export` and `co.set` move one place down. Company admin roles get `pp.sens`.                                                                                                      |

The old policy values of every company are kept in the audit log, as one entry with action
`company.leave_policy_migrated` per company (`before`: the old switches and the old values of each leave type; `after`:
the new policy).

## Before running it on real data

1. Take a backup: `pg_dump --format=custom --file=before-leave-law.dump "$DATABASE_URL"`.
2. Rehearse on a copy: restore the backup into a scratch database, run `pnpm db:deploy` against it, and compare per
   leave type the count and the sums of `allowanceDays`, `carriedOverDays` and `usedDays` in `LeaveBalance`, and the
   number of requests per type. All of them must be unchanged. (Done on the development data on 18 Dec 2026: no
   difference.)
3. Check that `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` prints an empty
   migration afterwards.

## Rolling back

The quickest and safest rollback is restoring the backup from step 1. That loses anything written after the
migration (requests, adjustments and sensitive details).

To roll back in place and keep new requests, run the following in one transaction, then deploy the previous app
version. It restores the old columns from the audit entry. Requests of the 4 new types have no place in the old app:
export them first (`SELECT * FROM "LeaveRequest" r JOIN "LeaveType" t ON t."id" = r."leaveTypeId" WHERE t."key" IN
('maternity', 'childbirth', 'exam', 'hajj')`), and only drop those types if that list is empty or was handled.

```sql
BEGIN;

-- 1. Old company switches and leave-type values, from the audit entry.
ALTER TABLE "Company"
  ADD COLUMN "carryOverEnabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "carryOverMaxDays" INTEGER NOT NULL DEFAULT 5;
UPDATE "Company" c SET
  "carryOverEnabled" = (a."before" ->> 'carryOverEnabled')::BOOLEAN,
  "carryOverMaxDays" = (a."before" ->> 'carryOverMaxDays')::INTEGER
FROM "AuditLog" a
WHERE a."companyId" = c."id" AND a."action" = 'company.leave_policy_migrated';

ALTER TABLE "LeaveType"
  ADD COLUMN "yearlyAllowance" INTEGER,
  ADD COLUMN "isPaid" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "requiresAttachment" BOOLEAN NOT NULL DEFAULT false;
UPDATE "LeaveType" t SET
  "yearlyAllowance" = (a."before" -> 'leaveTypes' -> t."key" ->> 'yearlyAllowance')::INTEGER,
  "isPaid" = COALESCE((a."before" -> 'leaveTypes' -> t."key" ->> 'isPaid')::BOOLEAN, true),
  "requiresAttachment" =
    COALESCE((a."before" -> 'leaveTypes' -> t."key" ->> 'requiresAttachment')::BOOLEAN, false)
FROM "AuditLog" a
WHERE a."companyId" = t."companyId" AND a."action" = 'company.leave_policy_migrated';

-- 2. The new leave types (only after their requests were exported or handled; see above).
DELETE FROM "LeaveType" WHERE "key" IN ('maternity', 'childbirth', 'exam', 'hajj');

-- 3. New columns and table. Adjustments and sensitive details are lost: export them first if needed.
DROP TABLE "LeaveAdjustment";
ALTER TABLE "Company"
  DROP COLUMN "leavePolicy",
  DROP COLUMN "leaveBaselineVersion",
  DROP COLUMN "leaveAccountStartYear";
ALTER TABLE "User"
  DROP COLUMN "birthDate",
  DROP COLUMN "gender",
  DROP COLUMN "hasDisability",
  DROP COLUMN "hardshipWork",
  DROP COLUMN "priorServiceMonths";
DROP TYPE "Gender";

-- 4. The permission and the old matrix order.
DELETE FROM "RolePermission" WHERE "permissionKey" = 'pp.sens';
DELETE FROM "Permission" WHERE "key" = 'pp.sens';
UPDATE "Permission" SET "sortOrder" = 10 WHERE "key" = 'rp.view';
UPDATE "Permission" SET "sortOrder" = 11 WHERE "key" = 'rp.export';
UPDATE "Permission" SET "sortOrder" = 12 WHERE "key" = 'co.set';

-- 5. Prisma's record of the migration.
DELETE FROM "_prisma_migrations" WHERE "migration_name" = '20261218100000_leave_law_14';

COMMIT;
```

Notes on what a rollback cannot undo:

- Annual and casual days approved after the migration were charged to the **annual** row. The old app reads casual from
  its own row, so after a rollback those casual days appear as annual days used. Move them by hand if that matters.
- Default leave-type names stay in their full form ("Annual leave"). That is harmless; rename them in the database if
  wanted.
- The carry-over job comes back with the old app and runs on the next 1 January.

## The sensitive details

Each column on `User` exists for one leave rule only. All are optional, and an unknown value means the rule is not
applied. Only people with `pp.sens` read or change them (`GET/PUT /api/employees/:id/sensitive`). Nobody changes
their own. The audit log records which fields changed (`employee.sensitive_updated`), never their values. They are
not sent to the employee: the leave form does not need them, and the server applies the rules.

| Column               | Rule it serves                                                                          |
| -------------------- | --------------------------------------------------------------------------------------- |
| `birthDate`          | 30 days of annual leave from the 50th birthday (Art. 124).                              |
| `gender`             | Maternity leave is a female worker's right (Art. 54). Refused only when recorded male.  |
| `hasDisability`      | 45 days of annual leave for persons with disabilities and of short stature (Art. 124).  |
| `hardshipWork`       | 7 more days for hazardous, unhealthy or remote work, set by ministerial decision (124). |
| `priorServiceMonths` | Service with earlier employers counts toward the 10 years for 30 days (Art. 124).       |
