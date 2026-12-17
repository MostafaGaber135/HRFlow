-- Each invite e-mail carries its own token, which expires. People invited before this change have no token:
-- an admin sends them a new invite ("Resend invite").
ALTER TABLE "User" ADD COLUMN "inviteTokenHash" CHAR(64),
ADD COLUMN "inviteExpiresAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "User_inviteTokenHash_key" ON "User"("inviteTokenHash");
