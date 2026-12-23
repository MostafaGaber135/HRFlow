-- Clearing notifications could not be undone. A cleared row stays until the next clear.
ALTER TABLE "Notification" ADD COLUMN "clearedAt" TIMESTAMP(3);
