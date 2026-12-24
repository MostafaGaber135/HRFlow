-- Base salaries, monthly allowances and deductions, each with its start date. Money is whole piasters.
CREATE TYPE "PayItemKind" AS ENUM ('allowance', 'deduction');

CREATE TABLE "EmployeeSalary" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "amountPiasters" INTEGER NOT NULL,
    "startsOn" DATE NOT NULL,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeSalary_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PayItem" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "kind" "PayItemKind" NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "amountPiasters" INTEGER NOT NULL,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PayItem_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "EmployeeSalary_companyId_userId_idx" ON "EmployeeSalary"("companyId", "userId");

CREATE UNIQUE INDEX "EmployeeSalary_userId_startsOn_key" ON "EmployeeSalary"("userId", "startsOn");

CREATE INDEX "PayItem_companyId_userId_idx" ON "PayItem"("companyId", "userId");

ALTER TABLE "EmployeeSalary" ADD CONSTRAINT "EmployeeSalary_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "EmployeeSalary" ADD CONSTRAINT "EmployeeSalary_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

ALTER TABLE "EmployeeSalary" ADD CONSTRAINT "EmployeeSalary_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

ALTER TABLE "PayItem" ADD CONSTRAINT "PayItem_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PayItem" ADD CONSTRAINT "PayItem_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

ALTER TABLE "PayItem" ADD CONSTRAINT "PayItem_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

ALTER TABLE "EmployeeSalary" ADD CONSTRAINT "EmployeeSalary_amount_check" CHECK ("amountPiasters" >= 0);
ALTER TABLE "PayItem" ADD CONSTRAINT "PayItem_amount_check" CHECK ("amountPiasters" > 0);
ALTER TABLE "PayItem" ADD CONSTRAINT "PayItem_period_check" CHECK ("endsOn" IS NULL OR "endsOn" >= "startsOn");
