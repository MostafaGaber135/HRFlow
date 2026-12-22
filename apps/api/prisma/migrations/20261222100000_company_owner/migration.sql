-- The company's owner: the person who created it. Only the owner can hand this over; other admins cannot change the
-- owner's role, status or address.
ALTER TABLE "User" ADD COLUMN "isOwner" BOOLEAN NOT NULL DEFAULT false;

-- Existing companies: the active admin who created it (from the audit log), else its longest-standing admin, active
-- ones first.
WITH ranked AS (
  SELECT
    u."id",
    ROW_NUMBER() OVER (
      PARTITION BY u."companyId"
      ORDER BY
        (u."status" = 'active' AND NOT u."awaitingPassword") DESC,
        EXISTS (
          SELECT 1 FROM "AuditLog" a
          WHERE a."companyId" = u."companyId" AND a."actorId" = u."id" AND a."action" = 'company.created'
        ) DESC,
        u."createdAt",
        u."id"
    ) AS place
  FROM "User" u
  JOIN "Role" r ON r."id" = u."roleId"
  WHERE r."key" = 'admin' AND r."isSystem"
)
UPDATE "User" SET "isOwner" = true FROM ranked WHERE ranked."id" = "User"."id" AND ranked.place = 1;

-- At most one per company; Prisma's schema cannot describe a partial index.
CREATE UNIQUE INDEX "User_one_owner_per_company" ON "User"("companyId") WHERE "isOwner";
