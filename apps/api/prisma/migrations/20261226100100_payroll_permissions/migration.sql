-- Payroll permissions, last in the matrix. No role gets them: the owner holds them by being the owner, and may open them
-- to the Company Admin role (docs/ROLES.md).
INSERT INTO "Permission" ("key", "groupKey", "sortOrder") VALUES
  ('payroll.view', 'pay', 15),
  ('payroll.manage', 'pay', 16)
ON CONFLICT ("key") DO UPDATE SET "sortOrder" = EXCLUDED."sortOrder";
