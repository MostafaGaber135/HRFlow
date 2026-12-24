// "Recent requests" on Home: your four latest leave requests (each opens its page) with type, dates, working days and status,
// and a "View all" link to My requests.
import type { RecentRequest, RequestStatus } from '@hrflow/shared';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { formatDateRange, formatDays } from '@/lib/calendar-format';
import { LEAVE_TYPE_ICON } from './leave-balance-cards';

export const REQUEST_STATUS_TONE: Record<RequestStatus, BadgeTone> = {
  draft: 'neutral',
  pending: 'warning',
  approved: 'success',
  rejected: 'danger',
  cancelled: 'neutral',
};

function RequestRow({ request }: { request: RecentRequest }) {
  const { t } = useTranslation('attendance');
  const { locale } = useLocale();
  return (
    <Link
      to="/requests/$requestId"
      params={{ requestId: request.id }}
      className="flex w-full items-center gap-3 border-t max-phone:px-4 border-border px-5 py-3.5 text-start text-body leading-normal text-inherit no-underline first:border-t-0 hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
    >
      <span className="grid size-9 flex-none place-items-center rounded-[10px] bg-primary-soft text-primary-soft-fg">
        <Icon icon={LEAVE_TYPE_ICON[request.type]} />
      </span>
      <span className="min-w-0 grow">
        <b>{t(`leaveType.${request.type}`)}</b>
        <small className="block text-caption leading-normal text-ink-muted">
          {formatDateRange(request.from, request.to, locale)} · {formatDays(request.days, locale)}
        </small>
      </span>
      <Badge tone={REQUEST_STATUS_TONE[request.status]}>
        {t(`requestStatus.${request.status}`)}
      </Badge>
    </Link>
  );
}

export function RecentRequests({ requests }: { requests: readonly RecentRequest[] }) {
  const { t } = useTranslation('attendance');
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle className="text-card-title">{t('recentRequests')}</CardTitle>
        <Link
          to="/requests"
          className="tap text-body-sm font-semibold text-primary no-underline hover:underline"
        >
          {t('viewAll')}
        </Link>
      </CardHeader>
      <div className="grid">
        {requests.length === 0 ? (
          <p className="m-0 px-5 py-6 text-body-sm text-ink-muted">{t('noRequests')}</p>
        ) : (
          requests.map((request) => <RequestRow key={request.id} request={request} />)
        )}
      </div>
    </Card>
  );
}
