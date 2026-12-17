// State of one "enter the code from your e-mail" step: digits, the check, its error and the wait before another
// code. `verify` does what the code is for; its failure is explained under the boxes.
import type { OtpChallenge, OtpCheckInput } from '@hrflow/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { notify } from '@/components/ui/toast';
import { EMPTY_CODE } from '@/components/ui/otp-input';
import { errorKey } from '@/lib/known-error';
import { codeMailState, resendCode } from '../api/auth-api';

const SECOND = 1000;
/** Asks every two seconds while the mail waits in the queue, for at most a minute. */
const MAIL_POLL_MILLISECONDS = 2 * SECOND;
const MAIL_POLL_LIMIT = 30;

/** True once the server says the e-mail with the latest code could not be sent. `round` changes with each code. */
function useCodeMailFailed(challengeId: string, round: number): boolean {
  const state = useQuery({
    queryKey: ['code-mail', challengeId, round],
    queryFn: () => codeMailState({ challengeId }),
    retry: false,
    refetchInterval: ({ state: { data, dataUpdateCount } }) =>
      data?.mail === 'pending' && dataUpdateCount < MAIL_POLL_LIMIT
        ? MAIL_POLL_MILLISECONDS
        : false,
  });
  return state.data?.mail === 'failed';
}

/** Counts down to a moment in real time, so a sleeping tab does not stretch the wait. */
function useSecondsUntil(moment: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
    }, SECOND);
    return () => {
      clearInterval(timer);
    };
  }, []);
  return Math.max(0, Math.ceil((moment - now) / SECOND));
}

/** Asking for another code, at most once a minute. */
function useResend({ challengeId, resendInSeconds }: OtpChallenge, onSent: () => void) {
  const { t } = useTranslation(['auth', 'errors']);
  const [resendAt, setResendAt] = useState(() => Date.now() + resendInSeconds * SECOND);
  const request = useMutation({
    mutationFn: () => resendCode({ challengeId }),
    onSuccess: (next) => {
      setResendAt(Date.now() + next.resendInSeconds * SECOND);
      onSent();
      notify.success(t('codeResent'));
    },
    onError: (error) => notify.danger(t(`errors:${errorKey(error)}`)),
  });
  return {
    resend: () => {
      request.mutate();
    },
    resending: request.isPending,
    resendInSeconds: useSecondsUntil(resendAt),
  };
}

export interface EmailCodeOptions {
  challenge: OtpChallenge;
  verify: (input: OtpCheckInput) => Promise<unknown>;
}

export function useEmailCode({ challenge, verify }: EmailCodeOptions) {
  const { t } = useTranslation(['auth', 'errors']);
  const firstBox = useRef<HTMLInputElement>(null);
  const [digits, setDigits] = useState(EMPTY_CODE);
  const [round, setRound] = useState(0);
  const mailFailed = useCodeMailFailed(challenge.challengeId, round);
  const check = useMutation({
    mutationFn: (code: string) => verify({ challengeId: challenge.challengeId, code }),
    onError: () => {
      setDigits(EMPTY_CODE);
    },
  });
  const resending = useResend(challenge, () => {
    setRound((value) => value + 1);
    setDigits(EMPTY_CODE);
    check.reset();
    firstBox.current?.focus();
  });
  // The boxes are locked during the check, so the cursor can only return afterwards.
  useEffect(() => {
    if (check.isError) firstBox.current?.focus();
  }, [check.isError, check.submittedAt]);
  return {
    firstBox,
    digits,
    setDigits,
    check: (code: string) => {
      if (!check.isPending) check.mutate(code);
    },
    locked: check.isPending || check.isSuccess,
    state: check.isError ? 'error' : check.isSuccess ? 'success' : 'idle',
    error: check.isError ? t(`errors:${errorKey(check.error)}`) : undefined,
    mailFailed,
    ...resending,
  } as const;
}
