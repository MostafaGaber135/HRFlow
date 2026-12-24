-- Payroll settings, monthly runs (one per company and month), payslips with their lines, and what the owner decides in
-- a draft.
ALTER TABLE "Company" ADD COLUMN "payrollSettings" JSONB NOT NULL DEFAULT '{}';

CREATE TYPE "PayrollRunStatus" AS ENUM ('draft', 'review', 'approved');

CREATE TYPE "PayrollDayChoice" AS ENUM ('deduct', 'waive');

CREATE TABLE "PayrollRun" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "month" CHAR(7) NOT NULL,
    "status" "PayrollRunStatus" NOT NULL DEFAULT 'draft',
    "calculatedAt" TIMESTAMP(3) NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "approvedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PayrollRun_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Payslip" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "runId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "snapshot" JSONB NOT NULL,
    "grossPiasters" INTEGER NOT NULL,
    "deductionsPiasters" INTEGER NOT NULL,
    "netPiasters" INTEGER NOT NULL,
    "shortfallPiasters" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Payslip_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PayslipLine" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "payslipId" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "kind" VARCHAR(32) NOT NULL,
    "amountPiasters" INTEGER NOT NULL,
    "details" JSONB NOT NULL,

    CONSTRAINT "PayslipLine_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PayrollDayDecision" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "runId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "choice" "PayrollDayChoice" NOT NULL,
    "reason" VARCHAR(300),

    CONSTRAINT "PayrollDayDecision_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PayrollManualFields" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "runId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "taxPiasters" INTEGER,
    "insurancePiasters" INTEGER,

    CONSTRAINT "PayrollManualFields_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PayrollAdjustment" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "runId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "amountPiasters" INTEGER NOT NULL,
    "reason" VARCHAR(300) NOT NULL,
    "sourceRunId" UUID,
    "sourceRequestId" UUID,
    "ignored" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PayrollAdjustment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PayrollRun_companyId_status_idx" ON "PayrollRun"("companyId", "status");

CREATE UNIQUE INDEX "PayrollRun_companyId_month_key" ON "PayrollRun"("companyId", "month");

CREATE INDEX "Payslip_companyId_userId_idx" ON "Payslip"("companyId", "userId");

CREATE UNIQUE INDEX "Payslip_runId_userId_key" ON "Payslip"("runId", "userId");

CREATE INDEX "PayslipLine_companyId_idx" ON "PayslipLine"("companyId");

CREATE UNIQUE INDEX "PayslipLine_payslipId_position_key" ON "PayslipLine"("payslipId", "position");

CREATE INDEX "PayrollDayDecision_companyId_idx" ON "PayrollDayDecision"("companyId");

CREATE UNIQUE INDEX "PayrollDayDecision_runId_userId_date_key" ON "PayrollDayDecision"("runId", "userId", "date");

CREATE INDEX "PayrollManualFields_companyId_idx" ON "PayrollManualFields"("companyId");

CREATE UNIQUE INDEX "PayrollManualFields_runId_userId_key" ON "PayrollManualFields"("runId", "userId");

CREATE INDEX "PayrollAdjustment_companyId_runId_idx" ON "PayrollAdjustment"("companyId", "runId");

CREATE UNIQUE INDEX "PayrollAdjustment_sourceRunId_sourceRequestId_key" ON "PayrollAdjustment"("sourceRunId", "sourceRequestId");

ALTER TABLE "PayrollRun" ADD CONSTRAINT "PayrollRun_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PayrollRun" ADD CONSTRAINT "PayrollRun_approvedById_fkey" FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

ALTER TABLE "Payslip" ADD CONSTRAINT "Payslip_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Payslip" ADD CONSTRAINT "Payslip_runId_fkey" FOREIGN KEY ("runId") REFERENCES "PayrollRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Payslip" ADD CONSTRAINT "Payslip_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

ALTER TABLE "PayslipLine" ADD CONSTRAINT "PayslipLine_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PayslipLine" ADD CONSTRAINT "PayslipLine_payslipId_fkey" FOREIGN KEY ("payslipId") REFERENCES "Payslip"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PayrollDayDecision" ADD CONSTRAINT "PayrollDayDecision_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PayrollDayDecision" ADD CONSTRAINT "PayrollDayDecision_runId_fkey" FOREIGN KEY ("runId") REFERENCES "PayrollRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PayrollDayDecision" ADD CONSTRAINT "PayrollDayDecision_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

ALTER TABLE "PayrollManualFields" ADD CONSTRAINT "PayrollManualFields_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PayrollManualFields" ADD CONSTRAINT "PayrollManualFields_runId_fkey" FOREIGN KEY ("runId") REFERENCES "PayrollRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PayrollManualFields" ADD CONSTRAINT "PayrollManualFields_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

ALTER TABLE "PayrollAdjustment" ADD CONSTRAINT "PayrollAdjustment_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PayrollAdjustment" ADD CONSTRAINT "PayrollAdjustment_runId_fkey" FOREIGN KEY ("runId") REFERENCES "PayrollRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PayrollAdjustment" ADD CONSTRAINT "PayrollAdjustment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

ALTER TABLE "PayrollRun" ADD CONSTRAINT "PayrollRun_month_check" CHECK ("month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');
ALTER TABLE "PayrollRun" ADD CONSTRAINT "PayrollRun_approved_check" CHECK (("status" = 'approved') = ("approvedAt" IS NOT NULL));
ALTER TABLE "Payslip" ADD CONSTRAINT "Payslip_net_check" CHECK ("netPiasters" >= 0 AND "shortfallPiasters" >= 0);
ALTER TABLE "PayrollManualFields" ADD CONSTRAINT "PayrollManualFields_check" CHECK ("taxPiasters" >= 0 AND "insurancePiasters" >= 0);
ALTER TABLE "PayrollDayDecision" ADD CONSTRAINT "PayrollDayDecision_reason_check" CHECK ("choice" = 'deduct' OR length(trim("reason")) > 0);
