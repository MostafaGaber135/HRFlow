-- Leave rules based on Labour Law No. 14 of 2025 (pending legal review; docs/LEAVE-LAW.md). Rollback steps:
-- docs/LEAVE-MIGRATION.md. Nothing is lowered: acquired rights stay (Promulgation Article 4).
--
-- The numbers below are LEGAL_BASELINE version '14/2025-r1' (packages/shared/src/legal-baseline.ts) as of this
-- migration; the app reads policies through normalizeLeavePolicy, which lifts any value a later baseline raises.

-- 1. Sensitive employee details for the leave rules (pp.sens only).
CREATE TYPE "Gender" AS ENUM ('female', 'male');
ALTER TABLE "User"
  ADD COLUMN "birthDate" DATE,
  ADD COLUMN "gender" "Gender",
  ADD COLUMN "hasDisability" BOOLEAN,
  ADD COLUMN "hardshipWork" BOOLEAN,
  ADD COLUMN "priorServiceMonths" INTEGER;

-- 2. The company leave policy. Old allowances become the new values where they were more generous.
ALTER TABLE "Company"
  ADD COLUMN "leavePolicy" JSONB,
  ADD COLUMN "leaveBaselineVersion" VARCHAR(32),
  ADD COLUMN "leaveAccountStartYear" INTEGER;

UPDATE "Company" AS c
SET "leavePolicy" = jsonb_build_object(
      'annual', jsonb_build_object(
        'firstYearDays', 15,
        'days', GREATEST(21, COALESCE(
          (SELECT "yearlyAllowance" FROM "LeaveType" t WHERE t."companyId" = c."id" AND t."key" = 'annual'), 0)),
        'seniorDays', 30,
        'disabilityDays', 45,
        'hardshipExtraDays', 7),
      'casual', jsonb_build_object(
        'maxDaysPerYear', GREATEST(7, COALESCE(
          (SELECT "yearlyAllowance" FROM "LeaveType" t WHERE t."companyId" = c."id" AND t."key" = 'casual'), 0)),
        'maxDaysPerRequest', 2),
      'settleWithinYears', 3,
      'leaveYearStartMonth', 1,
      'exam', jsonb_build_object('noticeDays', 10),
      'childbirth', jsonb_build_object('maxTimes', 3),
      'hajj', jsonb_build_object('calendarDays', 30),
      'maternity', jsonb_build_object('months', 4, 'maxTimes', 3)),
    "leaveBaselineVersion" = '14/2025-r1',
    "leaveAccountStartYear" = EXTRACT(YEAR FROM (now() AT TIME ZONE c."timeZone"))::INTEGER;

-- The settings this replaces, kept in the audit log so a rollback can restore them.
INSERT INTO "AuditLog" ("id", "companyId", "actorId", "action", "entityType", "entityId", "before", "after")
SELECT gen_random_uuid(), c."id", NULL, 'company.leave_policy_migrated', 'company', c."id"::TEXT,
  jsonb_build_object(
    'carryOverEnabled', c."carryOverEnabled",
    'carryOverMaxDays', c."carryOverMaxDays",
    'leaveTypes', (
      SELECT jsonb_object_agg(t."key", jsonb_build_object(
        'yearlyAllowance', t."yearlyAllowance",
        'isPaid', t."isPaid",
        'requiresAttachment', t."requiresAttachment"))
      FROM "LeaveType" t WHERE t."companyId" = c."id")),
  c."leavePolicy"
FROM "Company" c;

ALTER TABLE "Company"
  ALTER COLUMN "leavePolicy" SET NOT NULL,
  ALTER COLUMN "leaveBaselineVersion" SET NOT NULL,
  ALTER COLUMN "leaveAccountStartYear" SET NOT NULL,
  DROP COLUMN "carryOverEnabled",
  DROP COLUMN "carryOverMaxDays";

-- 3. Leave types: the new ones for every company; the old ones keep their ids, so every request keeps its type.
--    Default names become full names only where the company never renamed them.
INSERT INTO "LeaveType" ("id", "companyId", "key", "nameAr", "nameEn", "updatedAt")
SELECT gen_random_uuid(), c."id", v."key", v."nameAr", v."nameEn", now()
FROM "Company" c
CROSS JOIN (VALUES
  ('maternity', 'إجازة وضع', 'Maternity leave'),
  ('childbirth', 'إجازة يوم الولادة', 'Childbirth day'),
  ('exam', 'إجازة امتحان', 'Exam leave'),
  ('hajj', 'إجازة حج أو زيارة بيت المقدس', 'Hajj or Jerusalem leave')
) AS v("key", "nameAr", "nameEn")
ON CONFLICT ("companyId", "key") DO NOTHING;

UPDATE "LeaveType" SET "nameAr" = 'إجازة سنوية', "nameEn" = 'Annual leave'
  WHERE "key" = 'annual' AND "nameAr" = 'سنوية' AND "nameEn" = 'Annual';
UPDATE "LeaveType" SET "nameAr" = 'إجازة مرضية', "nameEn" = 'Sick leave'
  WHERE "key" = 'sick' AND "nameAr" = 'مرضية' AND "nameEn" = 'Sick';
UPDATE "LeaveType" SET "nameAr" = 'إجازة عارضة', "nameEn" = 'Casual leave'
  WHERE "key" = 'casual' AND "nameAr" = 'عارضة' AND "nameEn" = 'Casual';
UPDATE "LeaveType" SET "nameAr" = 'إجازة بدون أجر', "nameEn" = 'Unpaid leave'
  WHERE "key" = 'unpaid' AND "nameAr" = 'بدون أجر' AND "nameEn" = 'Unpaid';

-- What a type does now comes from LEAVE_CATALOGUE; the old values are in the audit entry above.
ALTER TABLE "LeaveType"
  DROP COLUMN "yearlyAllowance",
  DROP COLUMN "isPaid",
  DROP COLUMN "requiresAttachment";

-- 4. HR's manual balance adjustments.
CREATE TABLE "LeaveAdjustment" (
  "id" UUID NOT NULL,
  "companyId" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "year" INTEGER NOT NULL,
  "days" INTEGER NOT NULL,
  "reason" VARCHAR(500) NOT NULL,
  "createdById" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LeaveAdjustment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "LeaveAdjustment_days_not_zero" CHECK ("days" <> 0)
);
CREATE INDEX "LeaveAdjustment_companyId_userId_year_idx" ON "LeaveAdjustment"("companyId", "userId", "year");
ALTER TABLE "LeaveAdjustment" ADD CONSTRAINT "LeaveAdjustment_companyId_fkey"
  FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeaveAdjustment" ADD CONSTRAINT "LeaveAdjustment_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeaveAdjustment" ADD CONSTRAINT "LeaveAdjustment_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 5. Permission for the sensitive details, after pp.roles in the matrix; company admins get it.
INSERT INTO "Permission" ("key", "groupKey", "sortOrder") VALUES
  ('pp.sens', 'pp', 10),
  ('rp.view', 'rp', 11),
  ('rp.export', 'rp', 12),
  ('co.set', 'co', 13)
ON CONFLICT ("key") DO UPDATE SET "sortOrder" = EXCLUDED."sortOrder";

INSERT INTO "RolePermission" ("companyId", "roleId", "permissionKey")
SELECT r."companyId", r."id", 'pp.sens' FROM "Role" r WHERE r."key" = 'admin' AND r."isSystem"
ON CONFLICT DO NOTHING;
