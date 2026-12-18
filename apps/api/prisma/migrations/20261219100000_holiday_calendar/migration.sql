-- Phase 10B: the company holiday calendar says which days are official holidays (Art. 129) and which the company's
-- own, and attendance keeps who worked on a holiday for payroll. Existing holidays stay as they are ("company").

-- CreateEnum
CREATE TYPE "HolidayKind" AS ENUM ('official', 'company');

-- AlterTable
ALTER TABLE "Holiday" ADD COLUMN "kind" "HolidayKind" NOT NULL DEFAULT 'company',
ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "Attendance" ADD COLUMN "workedOnHoliday" BOOLEAN NOT NULL DEFAULT false;
