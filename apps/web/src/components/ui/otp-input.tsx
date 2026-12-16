// Six boxes for a code from an e-mail. Typing moves on, Backspace moves back, and a pasted or auto-filled code
// fills them all. Digits read left to right in Arabic too, and Arabic-Indic digits are accepted.
// <OtpInput label="Verification code" digits={digits} onDigitsChange={setDigits} onComplete={verify} />
import { OTP_LENGTH } from '@hrflow/shared';
import {
  useRef,
  type ChangeEvent,
  type ClipboardEvent,
  type FocusEvent,
  type KeyboardEvent,
  type Ref,
} from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { controlClassName } from './input';

export const EMPTY_CODE: readonly string[] = Array.from({ length: OTP_LENGTH }, () => '');

const ARABIC_ZERO = 0x0660;
const PERSIAN_ZERO = 0x06f0;

/** Digits of a text as 0–9, whichever keyboard wrote them. */
export function digitsIn(text: string): string {
  const western = text
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - ARABIC_ZERO))
    .replace(/[۰-۹]/g, (digit) => String(digit.charCodeAt(0) - PERSIAN_ZERO));
  return western.replace(/\D/g, '');
}

const BOX_CLASS = cn(
  controlClassName,
  'h-12 min-w-0 p-0 text-center text-title-md font-semibold tabular-nums',
);
const SUCCESS_CLASS =
  'border-success bg-success-soft text-success-soft-fg disabled:bg-success-soft disabled:text-success-soft-fg';

interface OtpInputProps {
  label: string;
  digits: readonly string[];
  onDigitsChange: (digits: readonly string[]) => void;
  /** Called with the whole code as soon as the last empty box is filled. */
  onComplete?: (code: string) => void;
  state?: 'idle' | 'error' | 'success';
  describedBy?: string;
  disabled?: boolean;
  /** The first box, to bring the cursor back after a wrong code. */
  firstBoxRef?: Ref<HTMLInputElement>;
}

type BoxActions = Pick<OtpInputProps, 'digits' | 'onDigitsChange' | 'onComplete'>;

/** What typing, deleting and pasting do to the six digits, and where the cursor goes next. */
function useBoxes({ digits, onDigitsChange, onComplete }: BoxActions) {
  const group = useRef<HTMLDivElement>(null);
  const boxes = () => [...(group.current?.querySelectorAll('input') ?? [])];
  const focusBox = (index: number) =>
    boxes()[Math.min(Math.max(index, 0), OTP_LENGTH - 1)]?.focus();
  const fillFrom = (start: number, text: string) => {
    const typed = digitsIn(text).slice(0, OTP_LENGTH - start);
    if (!typed) return;
    const next = digits.map((digit, index) => typed[index - start] ?? digit);
    onDigitsChange(next);
    focusBox(start + typed.length);
    if (next.every(Boolean)) onComplete?.(next.join(''));
  };
  const onChange = (event: ChangeEvent<HTMLInputElement>, index: number) => {
    // The box may hold its old digit and the new one; a phone's auto-fill puts the whole code here.
    const typed = digitsIn(event.target.value);
    const old = digits[index];
    fillFrom(index, typed.length === 2 && old ? typed.replace(old, '') : typed);
  };
  const onKeyDown = (event: KeyboardEvent, index: number) => {
    if (event.key === 'ArrowLeft') focusBox(index - 1);
    else if (event.key === 'ArrowRight') focusBox(index + 1);
    else if (event.key === 'Backspace') {
      const emptied = digits[index] ? index : Math.max(index - 1, 0);
      onDigitsChange(digits.map((digit, other) => (other === emptied ? '' : digit)));
      focusBox(emptied);
    } else return;
    event.preventDefault();
  };
  const onPaste = (event: ClipboardEvent) => {
    event.preventDefault();
    const text = digitsIn(event.clipboardData.getData('text'));
    const box = boxes().indexOf(event.target as HTMLInputElement);
    fillFrom(text.length >= OTP_LENGTH ? 0 : Math.max(box, 0), text);
  };
  return { group, onChange, onKeyDown, onPaste };
}

function boxProps(state: OtpInputProps['state'], disabled: boolean | undefined) {
  return {
    disabled,
    inputMode: 'numeric',
    'aria-invalid': state === 'error' ? true : undefined,
    className: cn(BOX_CLASS, state === 'success' && SUCCESS_CLASS),
    onFocus: (event: FocusEvent<HTMLInputElement>) => {
      event.target.select();
    },
  } as const;
}

export function OtpInput({ label, describedBy, firstBoxRef, state, ...props }: OtpInputProps) {
  const { t } = useTranslation('common');
  const { group, onChange, onKeyDown, onPaste } = useBoxes(props);
  return (
    <div
      ref={group}
      role="group"
      aria-label={label}
      aria-describedby={describedBy}
      dir="ltr"
      data-slot="otp-input"
      className="grid grid-cols-6 gap-2 max-phone:gap-1.5"
      onPaste={onPaste}
    >
      {props.digits.map((digit, index) => (
        <input
          key={index}
          {...boxProps(state, props.disabled)}
          ref={index === 0 ? firstBoxRef : undefined}
          value={digit}
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          aria-label={t('codeDigit', { number: index + 1, total: OTP_LENGTH })}
          onChange={(event) => {
            onChange(event, index);
          }}
          onKeyDown={(event) => {
            onKeyDown(event, index);
          }}
        />
      ))}
    </div>
  );
}
