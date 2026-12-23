// "* Required": what the star beside a label means. One per form, above its first field.
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';

export function RequiredMark() {
  return (
    <span aria-hidden="true" className="ms-0.5 font-semibold text-danger">
      *
    </span>
  );
}

export function RequiredLegend({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <p
      data-slot="required-legend"
      className={cn('m-0 text-caption font-normal text-ink-muted', className)}
    >
      <span aria-hidden="true" className="font-semibold text-danger">
        *
      </span>{' '}
      {t('required')}
    </p>
  );
}
