// A field for choosing a password: label, PasswordInput and, under it, the strength bar and the rule checklist
// that the input's description points to. Used on sign-up, reset, accepting an invite and changing a password.
import { useId, type ComponentProps, type ReactNode } from 'react';
import { Field } from './field';
import { PasswordInput } from './password-input';
import { PasswordStrength } from './password-strength';

type InputProps = Omit<
  ComponentProps<typeof PasswordInput>,
  'id' | 'aria-invalid' | 'aria-describedby' | 'aria-required'
>;

interface NewPasswordFieldProps extends InputProps {
  label: ReactNode;
  error?: string;
  /** The text typed so far, to tick the rules as they are met. */
  password: string;
  fieldClassName?: string;
  /** When the checklist is placed elsewhere (a narrow column), its id; the field then leaves it out and the
   * caller passes the error to that PasswordStrength. */
  rulesId?: string;
}

export function NewPasswordField({
  label,
  error,
  password,
  fieldClassName,
  rulesId: placedRulesId,
  ...inputProps
}: NewPasswordFieldProps) {
  const ownRulesId = useId();
  const rulesId = placedRulesId ?? ownRulesId;
  return (
    <div className="grid content-start gap-1.5">
      <Field className={fieldClassName} label={label} required>
        {(control) => (
          <PasswordInput
            {...control}
            {...inputProps}
            aria-invalid={error ? true : undefined}
            aria-describedby={[control['aria-describedby'], rulesId].filter(Boolean).join(' ')}
            autoComplete="new-password"
          />
        )}
      </Field>
      {placedRulesId ? null : <PasswordStrength id={rulesId} password={password} error={error} />}
    </div>
  );
}
