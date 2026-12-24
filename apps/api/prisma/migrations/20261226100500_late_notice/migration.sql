-- Whether a leave request was sent after the company's notice period, as it was on that day. Requests from before this
-- rule existed count as on time.
ALTER TABLE "LeaveRequest" ADD COLUMN "lateNotice" BOOLEAN NOT NULL DEFAULT false;
