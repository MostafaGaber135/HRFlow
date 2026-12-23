// How a first year's annual leave was worked out: "15 days a year × 9 of 12 months = 11.25, rounded up to 12".
// Shown wherever a prorated entitlement appears, so the figure is never a surprise (BUG-E4).
import type { Proration } from '@hrflow/shared';
import { useTranslation } from 'react-i18next';

const MONTHS_PER_YEAR = 12;
const HUNDREDTHS = 100;

export function useProrationText(): (proration: Proration) => string {
  const { t } = useTranslation('leave');
  return ({ tierDays, months, hardshipDays }) => {
    const exact = (tierDays * months) / MONTHS_PER_YEAR;
    const rounded = Math.ceil(exact);
    const result = Math.round(exact * HUNDREDTHS) / HUNDREDTHS;
    const formula = t(rounded === exact ? 'proration.exact' : 'proration.rounded', {
      tierDays,
      months,
      result,
      rounded,
    });
    return hardshipDays > 0
      ? `${formula} ${t('proration.hardship', { days: hardshipDays })}`
      : formula;
  };
}

export function ProrationNote({ proration }: { proration: Proration }) {
  const text = useProrationText();
  return <small className="block text-caption text-ink-muted">{text(proration)}</small>;
}
