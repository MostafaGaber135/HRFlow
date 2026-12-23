-- Deleted comments keep their row (who and when), and the server never returns their text again.
ALTER TABLE "RequestComment" ADD COLUMN "deletedAt" TIMESTAMP(3), ADD COLUMN "deletedById" UUID;
ALTER TABLE "RequestComment" ADD CONSTRAINT "RequestComment_deletedById_fkey"
  FOREIGN KEY ("deletedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
