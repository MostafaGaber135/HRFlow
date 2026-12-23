-- BUG-G1: an on/off switch for "check in only near the office". On for everyone, so no company changes behaviour.
ALTER TABLE "Company" ADD COLUMN "officeRestricted" BOOLEAN NOT NULL DEFAULT true;
