-- Permission to open the activity log (/admin/audit), last in the matrix; company admins get it.
INSERT INTO "Permission" ("key", "groupKey", "sortOrder") VALUES
  ('audit.view', 'co', 14)
ON CONFLICT ("key") DO UPDATE SET "sortOrder" = EXCLUDED."sortOrder";

INSERT INTO "RolePermission" ("companyId", "roleId", "permissionKey")
SELECT r."companyId", r."id", 'audit.view' FROM "Role" r WHERE r."key" = 'admin' AND r."isSystem"
ON CONFLICT DO NOTHING;
