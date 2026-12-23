// Label above a control, help text below, and an error sentence that replaces the help (bundle.css `field`).
// <Field label="Email" error={message}>{(control) => <Input {...control} />}</Field> wires id, aria-invalid and aria-describedby.
import { Label as RadixLabel } from 'radix-ui';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { RequiredMark } from './required-legend';

export function Label({ className, ...props }: ComponentProps<typeof RadixLabel.Root>) {
  return <RadixLabel.Root className={cn('text-label text-ink', className)} {...props} />;
}

export interface FieldControlProps {
  id: string;
  'aria-invalid': true | undefined;
  'aria-describedby': string | undefined;
  'aria-required'?: true | undefined;
}

interface FieldProps {
  label: ReactNode;
  /** A link or small button at the end of the label's row, e.g. "Forgot password?". */
  labelAction?: ReactNode;
  /** Marks the label with a star and tells screen readers; the form shows a <RequiredLegend />. */
  required?: boolean;
  help?: string;
  error?: string;
  className?: string;
  children: (control: FieldControlProps) => ReactNode;
}

export function Field({
  label,
  labelAction,
  required,
  help,
  error,
  className,
  children,
}: FieldProps) {
  const id = useId();
  const messageId = `${id}-message`;
  const message = error ?? help;
  return (
    <div data-slot="field" className={cn('grid content-start gap-1.5', className)}>
      <div data-slot="field-head" className="flex items-center justify-between gap-2">
        <span className="flex">
          <Label htmlFor={id}>{label}</Label>
          {required ? <RequiredMark /> : null}
        </span>
        {labelAction}
      </div>
      {children({
        id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': message ? messageId : undefined,
        'aria-required': required ? true : undefined,
      })}
      {message ? (
        <span
          id={messageId}
          data-slot={error ? 'field-error' : 'field-help'}
          className={cn(
            'text-caption font-normal text-ink-muted',
            error && 'font-medium text-danger',
          )}
        >
          {message}
        </span>
      ) : null}
    </div>
  );
}
