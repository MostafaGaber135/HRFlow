// Which entries are on screen ("1–25 of 130") with Previous and Next. The server cuts the pages.
import type { AuditPage } from '@hrflow/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { formatNumberRange } from '@/lib/bidi';

interface AuditPagerProps {
  data: AuditPage;
  /** True while the next page loads. */
  busy: boolean;
  onPage: (page: number) => void;
}

export function AuditPager({ data, busy, onPage }: AuditPagerProps) {
  const { t } = useTranslation('audit');
  const { page, pageSize, total, items } = data;
  const first = (page - 1) * pageSize + 1;
  const range = formatNumberRange(`${String(first)}–${String(first + items.length - 1)}`);
  return (
    <nav
      aria-label={t('pages')}
      className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-3 max-phone:px-4"
    >
      <span className="text-body-sm text-ink-muted" aria-live="polite">
        {t('shown', { range, total })}
      </span>
      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={busy || page === 1}
          onClick={() => {
            onPage(page - 1);
          }}
        >
          <Icon icon={ChevronLeft} size="sm" directional />
          {t('previous')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={busy || page * pageSize >= total}
          onClick={() => {
            onPage(page + 1);
          }}
        >
          {t('next')}
          <Icon icon={ChevronRight} size="sm" directional />
        </Button>
      </div>
    </nav>
  );
}
