-- Readable employee numbers (EMP-0001) per company. The database gives them on insert, from a counter on the
-- company row, so two people added at the same moment never get the same number; existing people are numbered
-- by hire date.

ALTER TABLE "Company" ADD COLUMN "nextEmployeeNumber" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "User" ADD COLUMN "employeeNumber" INTEGER;

WITH numbered AS (
  SELECT "id",
         ROW_NUMBER() OVER (PARTITION BY "companyId" ORDER BY "joinedOn", "createdAt", "id") AS "number"
  FROM "User"
)
UPDATE "User" SET "employeeNumber" = numbered."number"
FROM numbered WHERE "User"."id" = numbered."id";

UPDATE "Company" SET "nextEmployeeNumber" = COALESCE(
  (SELECT MAX("employeeNumber") FROM "User" WHERE "User"."companyId" = "Company"."id"), 0) + 1;

-- The UPDATE locks the company row until the insert's transaction ends, so numbers are handed out one at a time.
CREATE FUNCTION "assign_employee_number"() RETURNS TRIGGER AS $$
BEGIN
  IF NEW."employeeNumber" IS NULL THEN
    UPDATE "Company" SET "nextEmployeeNumber" = "nextEmployeeNumber" + 1
    WHERE "id" = NEW."companyId"
    RETURNING "nextEmployeeNumber" - 1 INTO NEW."employeeNumber";
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "User_assign_employee_number"
BEFORE INSERT ON "User"
FOR EACH ROW EXECUTE FUNCTION "assign_employee_number"();

ALTER TABLE "User" ALTER COLUMN "employeeNumber" SET NOT NULL;
CREATE UNIQUE INDEX "User_companyId_employeeNumber_key" ON "User"("companyId", "employeeNumber");
