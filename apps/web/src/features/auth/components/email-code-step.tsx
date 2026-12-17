// "Check your e-mail": the six boxes, the confirm button, another code after a minute, and a way back. Used by
// sign-up, sign-in, forgotten passwords, invites and the profile's address change.
import { OTP_LENGTH } from '@hrflow/shared';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { MailX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Note } from '@/components/ui/note';
import { OtpInput } from '@/components/ui/otp-input';
import { isolateNumbers } from '@/lib/bidi';
import { cn } from '@/lib/cn';
import { useEmailCode, type EmailCodeOptions } from '../hooks/use-email-code';

interface EmailCodeStepProps extends EmailCodeOptions {
  onBack: () => void;
  backLabel: string;
}

const twoDigits = (value: number) => String(value).padStart(2, '0');
const SECONDS_PER_MINUTE = 60;
const toClock = (seconds: number) =>
  `${twoDigits(Math.floor(seconds / SECONDS_PER_MINUTE))}:${twoDigits(seconds % SECONDS_PER_MINUTE)}`;

type CodeState = ReturnType<typeof useEmailCode>;

function CodeBoxes({ step }: { step: CodeState }) {
  const { t } = useTranslation('auth');
  const messageId = useId();
  return (
    <div className="grid gap-2">
      <OtpInput
        label={t('verificationCode')}
        digits={step.digits}
        onDigitsChange={step.setDigits}
        onComplete={step.check}
        state={step.state}
        describedBy={messageId}
        disabled={step.locked}
        firstBoxRef={step.firstBox}
      />
      <p
        id={messageId}
        role={step.error ? 'alert' : undefined}
        className={cn(
          'm-0 text-caption',
          step.error ? 'font-medium text-danger' : 'font-normal text-ink-muted',
        )}
      >
        {step.error ?? isolateNumbers(t('codeHint'))}
      </p>
    </div>
  );
}

function ResendButton({ step }: { step: CodeState }) {
  const { t } = useTranslation('auth');
  const waiting = step.resendInSeconds > 0;
  return (
    <Button
      variant="ghost"
      size="sm"
      className="px-1 tabular-nums"
      disabled={waiting || step.resending || step.locked}
      onClick={step.resend}
    >
      {waiting
        ? isolateNumbers(t('resendIn', { time: toClock(step.resendInSeconds) }))
        : t('resendCode')}
    </Button>
  );
}

export function EmailCodeStep({ onBack, backLabel, ...options }: EmailCodeStepProps) {
  const { t } = useTranslation('auth');
  const step = useEmailCode(options);
  const code = step.digits.join('');
  const complete = code.length === OTP_LENGTH;
  return (
    <form
      className="grid gap-(--auth-form-gap,16px)"
      onSubmit={(event) => {
        event.preventDefault();
        if (complete) step.check(code);
      }}
    >
      {step.mailFailed ? (
        <div role="alert">
          <Note tone="danger" icon={MailX}>
            {t('codeMailFailed')}
          </Note>
        </div>
      ) : null}
      <CodeBoxes step={step} />
      <Button
        type="submit"
        size="lg"
        className="h-(--auth-button-h,48px)"
        disabled={!complete || step.locked}
      >
        {t('confirmCode')}
      </Button>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <Button variant="ghost" size="sm" className="px-1" onClick={onBack}>
          {backLabel}
        </Button>
        <ResendButton step={step} />
      </div>
    </form>
  );
}
