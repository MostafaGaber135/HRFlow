-- A check-in on any day off (weekend or holiday) is flagged, not only on a holiday, and an early check-out is kept.
ALTER TABLE "Attendance" RENAME COLUMN "workedOnHoliday" TO "workedOnDayOff";
ALTER TABLE "Attendance" ADD COLUMN "leftEarly" BOOLEAN NOT NULL DEFAULT false;

-- Check-ins already stored on a day off: flagged, and never late.
UPDATE "Attendance" AS a
SET "workedOnDayOff" = true, "status" = 'present', "minutesLate" = 0
FROM "Company" AS c
WHERE c."id" = a."companyId"
  AND a."checkInAt" IS NOT NULL
  AND (
    NOT (EXTRACT(DOW FROM a."workDate")::int = ANY (c."workingWeekdays"))
    OR EXISTS (
      SELECT 1 FROM "Holiday" AS h WHERE h."companyId" = a."companyId" AND h."date" = a."workDate"
    )
  );
