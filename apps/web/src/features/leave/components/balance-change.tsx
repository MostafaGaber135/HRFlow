// "Annual leave 21 → 19": a balance before and after a request, the arrow following the reading direction. Used in
// the new-request preview and on a request's page, where the approver sees the same figures as the person.
import type { BalanceImpact } from '@hrflow/shared';
import { ArrowRight, Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { DayCount } from '@/components/hr/day-count';
import { Icon } from '@/components/ui/icon';
import { Note } from '@/components/ui/note';
import { formatDays } from '@/lib/calendar-format';
import { cn } from '@/lib/cn';

const NO_VALUE = '—';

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
        <DayCount days={before} />
        <Icon icon={ArrowRight} directional className="size-3.5 text-ink-muted" />
        <DayCount days={after} className={cn(short && 'text-danger')} />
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

interface ImpactLinesProps {
  impact: readonly BalanceImpact[];
}

/** What approving a request does, by leave year; the years are named only when there is more than one. */
export function ImpactLines({ impact }: ImpactLinesProps) {
  const { t } = useTranslation('leave');
  const { locale } = useLocale();
  const split = impact.length > 1;
  return (
    <div className="grid">
      {impact.map(({ year, before, after, casual }) => (
        <div
          key={year}
          className={cn(split && 'border-b border-border py-2 last-of-type:border-b-0')}
        >
          {split ? (
            <div className="flex justify-between gap-3 text-caption text-ink-muted">
              <span>{t('change.leaveYear', { year })}</span>
              <span>{formatDays(before - after, locale)}</span>
            </div>
          ) : null}
          {casual ? (
            <BalanceChange
              label={t(split ? 'change.casualUsed' : 'change.casualThisYear')}
              before={casual.usedBefore}
              after={casual.usedAfter}
              of={casual.maxDaysPerYear}
            />
          ) : null}
          <BalanceChange label={t('change.annual')} before={before} after={after} />
        </div>
      ))}
      {impact.some(({ casual }) => casual) ? <CasualNote /> : null}
    </div>
  );
}

function ShortChange({ label, before, after }: { label: string; before: number; after: number }) {
  const { t } = useTranslation('leave');
  return (
    <span
      role="group"
      aria-label={t('change.aria', { label, before, after })}
      className="grid justify-items-start whitespace-nowrap"
    >
      <small className="text-caption text-ink-muted">{label}</small>
      <span className="inline-flex items-center gap-1.5 tabular-nums">
        <DayCount days={before} />
        <Icon icon={ArrowRight} directional className="size-3.5 text-ink-muted" />
        <DayCount days={after} className="font-semibold" />
      </span>
    </span>
  );
}

/** "Annual 21 → 19" for a table cell, one line per leave year; a dash for leave that uses no balance. */
export function ImpactCell({ impact }: ImpactLinesProps) {
  const { t } = useTranslation('leave');
  if (impact.length === 0) return NO_VALUE;
  return (
    <span className="grid justify-items-start gap-0.5">
      {impact.map(({ year, before, after }) => (
        <ShortChange
          key={year}
          label={impact.length > 1 ? t('change.annualIn', { year }) : t('change.annualShort')}
          before={before}
          after={after}
        />
      ))}
    </span>
  );
}
