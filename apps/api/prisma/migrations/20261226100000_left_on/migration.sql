-- The last working day of somebody who left. Payroll pays up to and including it.
ALTER TABLE "User" ADD COLUMN "leftOn" DATE;

-- People who were deactivated before: the day the activity log says so, in the company's time zone. Without an entry it
-- stays empty, and payroll asks for it.
UPDATE "User" u SET "leftOn" = last."day"
FROM (
  SELECT a."companyId", a."entityId", MAX((a."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE c."timeZone")::date) AS "day"
  FROM "AuditLog" a
  JOIN "Company" c ON c."id" = a."companyId"
  WHERE a."entityType" = 'employee'
    AND (a."action" = 'employee.deactivated' OR (
      a."action" = 'employee.updated' AND a."after"->>'status' = 'inactive' AND a."before"->>'status' <> 'inactive'))
  GROUP BY a."companyId", a."entityId"
) last
WHERE u."status" = 'inactive' AND last."companyId" = u."companyId" AND last."entityId" = u."id"::text;
