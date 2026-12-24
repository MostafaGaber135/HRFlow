// A payslip's lines: what each is, how it was worked out, and its amount, then the total. The words come from
// payslip-text.ts in packages/shared, so the page says what the PDF and the Excel file say.
import { ACCOUNTANT_NOTE, explainLine, lineLabel, type PayslipLine } from '@hrflow/shared';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { formatDateRange } from '@/lib/calendar-format';
import { Money } from './money';

function Line({ line }: { line: PayslipLine }) {
  const { locale } = useLocale();
  const { from, to } = line.details;
  const explanation = explainLine(line, locale);
  return (
    <li className="flex items-start justify-between gap-4 py-2.5">
      <span className="grid min-w-0 gap-0.5">
        <span className="font-medium wrap-anywhere">{lineLabel(line, locale)}</span>
        {from && to ? (
          <small className="text-caption text-ink-muted">{formatDateRange(from, to, locale)}</small>
        ) : null}
        {explanation ? (
          <small className="text-caption text-ink-muted wrap-anywhere">
            <bdi>{explanation}</bdi>
          </small>
        ) : null}
      </span>
      <Money piasters={line.amountPiasters} className="font-semibold" />
    </li>
  );
}

interface PayslipLinesProps {
  lines: readonly PayslipLine[];
  netPiasters: number;
  /** Deductions beyond the pay, which were not taken. */
  shortfallPiasters?: number;
}

export function PayslipLines({ lines, netPiasters, shortfallPiasters = 0 }: PayslipLinesProps) {
  const { t } = useTranslation('payroll');
  const { locale } = useLocale();
  const manual = lines.some(({ kind }) => kind === 'tax' || kind === 'insurance');
  return (
    <div>
      <ul className="m-0 list-none divide-y divide-border p-0 text-body-sm">
        {lines.map((line, index) => (
          <Line key={index} line={line} />
        ))}
      </ul>
      <div className="flex items-center justify-between gap-4 border-t-2 border-border-strong pt-3">
        <b>{t('net')}</b>
        <Money piasters={netPiasters} className="text-title-md font-bold" />
      </div>
      {shortfallPiasters > 0 ? (
        <p className="m-0 mt-2 text-caption text-danger">
          {t('shortfall')} <Money piasters={shortfallPiasters} />
        </p>
      ) : null}
      {manual ? (
        <p className="m-0 mt-2 text-caption text-ink-muted">
          {t('manualNote', { note: ACCOUNTANT_NOTE[locale] })}
        </p>
      ) : null}
    </div>
  );
}
