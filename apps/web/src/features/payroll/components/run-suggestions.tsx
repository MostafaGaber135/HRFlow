// Leave decided after its month was approved: that month stays as it is, and the owner adds the difference here as an
// adjustment, or ignores it.
import type { PayrollRun, PayrollSuggestion } from '@hrflow/shared';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { formatIsoDate, formatMonthYear } from '@/lib/calendar-format';
import { useRunChange } from '../hooks/use-change';
import { Money } from './money';

function Suggestion({
  runId,
  suggestion,
  editable,
}: {
  runId: string;
  suggestion: PayrollSuggestion;
  editable: boolean;
}) {
  const { t } = useTranslation('payroll');
  const { locale } = useLocale();
  const { change, pending } = useRunChange(runId);
  const { requestStatus, requestCode, month, dates, person, amountPiasters } = suggestion;
  const approved = requestStatus === 'approved';
  const text = {
    code: requestCode,
    month: formatMonthYear(month, locale),
    dates: dates
      .map((date) => formatIsoDate(date, locale, true))
      .join(locale === 'ar' ? '، ' : ', '),
  };
  const reason = t(approved ? 'suggestion.approved' : 'suggestion.rejected', text);
  const answer = (action: 'add' | 'ignore') => {
    const { runId: from, requestId } = suggestion;
    change({ action: 'suggestions', body: { runId: from, requestId, action, reason } });
  };
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <span className="grid min-w-0 text-body-sm">
        <b>{person.name[locale]}</b>
        <span className="text-ink-muted wrap-anywhere">{reason}</span>
      </span>
      <span className="flex flex-wrap items-center gap-2">
        <Money piasters={amountPiasters} className="font-semibold" />
        {editable ? (
          <>
            <Button
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => {
                answer('add');
              }}
            >
              {t('suggestion.add')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={pending}
              onClick={() => {
                answer('ignore');
              }}
            >
              {t('suggestion.ignore')}
            </Button>
          </>
        ) : null}
      </span>
    </li>
  );
}

export function RunSuggestions({ run, editable }: { run: PayrollRun; editable: boolean }) {
  const { t } = useTranslation('payroll');
  if (run.suggestions.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-card-title">{t('suggestion.title')}</CardTitle>
      </CardHeader>
      <CardBody className="py-2 max-phone:py-2">
        <p className="m-0 pt-1 text-body-sm text-ink-muted">{t('suggestion.body')}</p>
        <ul className="m-0 list-none divide-y divide-border p-0">
          {run.suggestions.map((suggestion) => (
            <Suggestion
              key={`${suggestion.runId}-${suggestion.requestId}`}
              runId={run.id}
              suggestion={suggestion}
              editable={editable}
            />
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}
