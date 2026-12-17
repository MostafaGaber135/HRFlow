-- Whether the e-mail with a code was sent or failed, so the code screen can say "the e-mail could not be sent".
ALTER TABLE "OtpChallenge" ADD COLUMN "mailSentAt" TIMESTAMP(3);
ALTER TABLE "OtpChallenge" ADD COLUMN "mailFailedAt" TIMESTAMP(3);
