// One-time codes sent by e-mail: the rules both sides show and check, and the messages of the code flow.
// A challenge is one request for a code; the web keeps its id, the server keeps everything else.
import { z } from 'zod';

export const OTP_LENGTH = 6;
export const OTP_LIFETIME_MINUTES = 10;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_SECONDS = 60;

/** What the server answers when it sends (or, for an unknown address, pretends to send) a code. */
export const otpChallengeSchema = z.object({
  challengeId: z.uuid(),
  /** Seconds until another code may be asked for. */
  resendInSeconds: z.number().int().min(0),
});
export type OtpChallenge = z.infer<typeof otpChallengeSchema>;

export const otpCodeSchema = z.string().regex(/^[0-9]{6}$/);

export const otpCheckSchema = z.object({ challengeId: z.uuid(), code: otpCodeSchema });
export type OtpCheckInput = z.infer<typeof otpCheckSchema>;

export const otpResendSchema = z.object({ challengeId: z.uuid() });
export type OtpResendInput = z.infer<typeof otpResendSchema>;

/** Whether the e-mail with the latest code went out: `failed` lets the code screen say so and offer another. */
export const OTP_MAIL_STATES = ['pending', 'sent', 'failed'] as const;
export const otpMailStateSchema = z.object({ mail: z.enum(OTP_MAIL_STATES) });
export type OtpMailState = z.infer<typeof otpMailStateSchema>;
