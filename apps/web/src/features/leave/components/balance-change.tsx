// "Annual leave 21 → 19": a balance before and after a request, the arrow following the reading direction. Used in
// the new-request preview and on a request's page, where the approver sees the same figures as the person.
import type { BalanceImpact } from '@hrflow/shared';
import { ArrowRight, Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/icon';
import { Note } from '@/components/ui/note';
import { cn } from '@/lib/cn';

interface BalanceChangeProps {
  label: string;
  before: number;
  after: number;
  /** "of 7": the cap a yearly count runs up to. */
  of?: number;
}

export function BalanceChange({ label, before, after, of }: BalanceChangeProps) {
  const { t } = useTranslation('leave');
  const short = after < 0 || (of !== undefined && after > of);
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <span>{label}</span>
      <b
        className="inline-flex items-center gap-1.5 tabular-nums"
        aria-label={t('change.aria', { label, before, after })}
      >
        <span>{before}</span>
        <Icon icon={ArrowRight} directional className="size-3.5 text-ink-muted" />
        <span className={cn(short && 'text-danger')}>{after}</span>
        {of === undefined ? null : (
          <small className="font-normal text-ink-muted">{t('change.of', { total: of })}</small>
        )}
      </b>
    </div>
  );
}

/** Casual leave is counted twice: against its yearly cap and against the annual balance it is taken from. */
export function CasualNote() {
  const { t } = useTranslation('leave');
  return (
    <Note tone="info" icon={Info} className="mt-2">
      {t('change.casualFromAnnual')}
    </Note>
  );
}

/** What approving a request does, as the server worked it out (annual and casual requests not yet decided). */
export function ImpactLines({ impact }: { impact: BalanceImpact }) {
  const { t } = useTranslation('leave');
  return (
    <div className="grid">
      {impact.casual ? (
        <BalanceChange
          label={t('change.casualThisYear')}
          before={impact.casual.usedBefore}
          after={impact.casual.usedAfter}
          of={impact.casual.maxDaysPerYear}
        />
      ) : null}
      <BalanceChange label={t('change.annual')} before={impact.before} after={impact.after} />
      {impact.casual ? <CasualNote /> : null}
    </div>
  );
}
