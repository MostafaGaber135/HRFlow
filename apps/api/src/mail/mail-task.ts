// What waits in the mail queue. A task only says which message and for whom: codes, names and links are looked up
// or made by the worker, so nothing secret is ever stored in Redis.
import type { Locale } from '@hrflow/shared';

export type AccountMailType =
  | 'welcome'
  | 'passwordChanged'
  | 'emailChanged'
  | 'invite'
  | 'resetRequested'
  /** "New sign-in to your account", with the "This wasn't me" link of `alertId`. */
  | 'newSignIn'
  /** Other devices, or one named device (`deviceLabel`), were signed out. */
  | 'sessionsEnded';

export type MailTask =
  /** Sends nothing; `pnpm mail:test` uses it to see that a worker is running. */
  | { kind: 'check' }
  /** Removes expired codes and unconfirmed sign-ups. */
  | { kind: 'purge' }
  | { kind: 'otp'; challengeId: string }
  | {
      kind: 'account';
      type: AccountMailType;
      userId: string;
      /** The language on screen when the person asked; otherwise their saved one. */
      locale?: Locale;
      /** Only for emailChanged, which goes to the address the account had before. */
      formerEmail?: string;
      /** Only for newSignIn: the alert whose link the worker makes. */
      alertId?: string;
      /** Only for sessionsEnded about one device: its User-Agent, worded by the worker. */
      endedDevice?: string | null;
      /** Only for sessionsEnded: when it happened (ISO). */
      at?: string;
    }
  | { kind: 'notification'; notificationId: string };
