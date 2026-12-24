// An amount as people read it, "12,000.50 EGP", in one piece in both directions; and the text field one is typed in.
// <Money piasters={1200050} /> and <MoneyField label=… value={text} onChange={setText} />.
import { formatMoney } from '@hrflow/shared';
import { useLocale } from '@/app/providers/locale-provider';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/cn';

export function Money({ piasters, className }: { piasters: number; className?: string }) {
  const { locale } = useLocale();
  return (
    <span
      className={cn('whitespace-nowrap tabular-nums', piasters < 0 && 'text-danger', className)}
    >
      <bdi dir={locale === 'ar' ? 'rtl' : 'ltr'}>{formatMoney(piasters, locale)}</bdi>
    </span>
  );
}

interface MoneyFieldProps {
  label: string;
  value: string;
  onChange: (text: string) => void;
  required?: boolean;
  help?: string;
  error?: string;
}

export function MoneyField({ label, value, onChange, ...field }: MoneyFieldProps) {
  return (
    <Field label={label} {...field}>
      {(control) => (
        <Input
          {...control}
          dir="ltr"
          inputMode="decimal"
          autoComplete="off"
          className="tabular-nums rtl:text-right"
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      )}
    </Field>
  );
}
