-- The days of a request in each leave year it touches. Every existing request keeps all its days in the leave year it
-- starts in, exactly as it was charged, so no balance changes here.
CREATE TABLE "LeaveRequestYear" (
    "id" UUID NOT NULL,
    "companyId" UUID NOT NULL,
    "requestId" UUID NOT NULL,
    "year" INTEGER NOT NULL,
    "days" INTEGER NOT NULL,

    CONSTRAINT "LeaveRequestYear_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LeaveRequestYear_requestId_year_key" ON "LeaveRequestYear"("requestId", "year");
CREATE INDEX "LeaveRequestYear_companyId_year_idx" ON "LeaveRequestYear"("companyId", "year");

ALTER TABLE "LeaveRequestYear" ADD CONSTRAINT "LeaveRequestYear_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LeaveRequestYear" ADD CONSTRAINT "LeaveRequestYear_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "LeaveRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "LeaveRequestYear" ("id", "companyId", "requestId", "year", "days")
SELECT gen_random_uuid(), r."companyId", r."id",
       EXTRACT(YEAR FROM r."startDate")::int
         - CASE WHEN EXTRACT(MONTH FROM r."startDate")::int < COALESCE((c."leavePolicy"->>'leaveYearStartMonth')::int, 1)
                THEN 1 ELSE 0 END,
       r."workingDays"
FROM "LeaveRequest" r
JOIN "Company" c ON c."id" = r."companyId";
