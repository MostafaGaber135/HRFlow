// Strength bar and rule checklist under a new password. The rules come from @hrflow/shared, the same ones the
// server checks, so a password with every item ticked is always accepted. Spoken: the strength, and each rule's state.
import {
  meetsPasswordRule,
  PASSWORD_RULES,
  passwordStrength,
  type PasswordRule,
  type PasswordStrength as Strength,
} from '@hrflow/shared';
import { Check, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { Icon } from './icon';

const SEGMENTS = 4;
/** Short enough for one line on a 320px phone; screen readers hear the full rule instead. */
const SHORT_RULE: Record<PasswordRule, string> = {
  length: '8+',
  lowercase: 'a–z',
  uppercase: 'A–Z',
  digit: '0–9',
  symbol: '!@#',
};
const FILLED: Record<Strength, number> = { empty: 0, weak: 1, fair: 2, good: 3, strong: 4 };
const TONE: Record<Strength, string> = {
  empty: 'bg-border',
  weak: 'bg-danger',
  fair: 'bg-warning',
  good: 'bg-success',
  strong: 'bg-success',
};

function StrengthBar({ strength, error }: { strength: Strength; error?: string }) {
  const { t } = useTranslation('auth');
  const level = strength === 'empty' ? null : t('strengthIs', { level: t(`strength.${strength}`) });
  return (
    <div className="flex items-center gap-2">
      <div aria-hidden="true" className="flex flex-1 gap-1">
        {Array.from({ length: SEGMENTS }, (_, index) => (
          <span
            key={index}
            className={cn(
              'h-1 flex-1 rounded-full bg-border',
              index < FILLED[strength] && TONE[strength],
            )}
          />
        ))}
      </div>
      <span
        aria-live="polite"
        data-slot={error ? 'field-error' : undefined}
        className={cn('text-caption font-medium text-ink-muted', error && 'text-danger')}
      >
        {error ?? level}
      </span>
    </div>
  );
}

interface PasswordStrengthProps {
  password: string;
  id?: string;
  /** Shown in place of the strength, on the bar's line, so a narrow label row never wraps. */
  error?: string;
}

export function PasswordStrength({ password, id, error }: PasswordStrengthProps) {
  const { t } = useTranslation('auth');
  return (
    <div id={id} data-slot="password-strength" className="grid gap-1">
      <StrengthBar strength={passwordStrength(password)} error={error} />
      <ul
        aria-label={t('passwordRules')}
        dir="ltr"
        className="m-0 flex list-none flex-wrap gap-x-3 gap-y-0.5 p-0 text-caption text-ink-muted rtl:justify-end"
      >
        {PASSWORD_RULES.map((rule) => {
          const met = meetsPasswordRule(password, rule);
          return (
            <li key={rule} className={cn('flex items-center gap-1', met && 'text-success')}>
              <Icon icon={met ? Check : X} size="badge" />
              <span aria-hidden="true">{SHORT_RULE[rule]}</span>
              <span className="sr-only">
                {t(`passwordRule.${rule}`)}: {t(met ? 'ruleMet' : 'ruleMissing')}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
