// "My requests" table: code, type, period, days, date submitted and status. The whole row opens the request;
// the code is a real link for the keyboard.
import type { LeaveRequestList } from '@hrflow/shared';
import { Link, useNavigate } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { LEAVE_TYPE_ICON } from '@/components/hr/leave-balance-cards';
import { Icon } from '@/components/ui/icon';
import {
  ResponsiveTable,
  TableCell,
  TableHead,
  TableRow,
  TableSkeletonRow,
  TableWrap,
  TABLE_EDGE_INSET,
} from '@/components/ui/table';
import { formatDateRange } from '@/lib/calendar-format';
import { formatShortDate } from '@/lib/format';
import { AttachmentLink } from './attachment-link';
import { RequestStatusBadge } from './request-status-badge';

type RequestSummary = LeaveRequestList['items'][number];

/** A draft has not been submitted yet. */
const NO_VALUE = '—';
const LOADING_ROWS = 5;
const LOADING_BARS = ['w-15', 'w-20', 'w-27.5', 'w-5', 'w-15', 'w-20', ''].map((barClassName) => ({
  barClassName,
}));

function TableHeader() {
  const { t } = useTranslation('leave');
  return (
    <thead>
      <TableRow>
        <TableHead>{t('columnId')}</TableHead>
        <TableHead>{t('columnType')}</TableHead>
        <TableHead>{t('columnPeriod')}</TableHead>
        <TableHead>{t('columnDays')}</TableHead>
        <TableHead>{t('columnSubmitted')}</TableHead>
        <TableHead>{t('columnStatus')}</TableHead>
        <TableHead aria-hidden="true" />
      </TableRow>
    </thead>
  );
}

/** The leave type with its icon, and the request's file under it when there is one. */
function TypeCell({ request }: { request: RequestSummary }) {
  const { t } = useTranslation(['attendance', 'leave']);
  return (
    <TableCell label={t('leave:columnType')}>
      <span className="flex items-center gap-2">
        <span className="grid size-7 flex-none place-items-center rounded-segment bg-primary-soft text-primary-soft-fg">
          <Icon icon={LEAVE_TYPE_ICON[request.type]} />
        </span>
        <span className="grid min-w-0 grid-cols-[minmax(0,1fr)] justify-items-start">
          {t(`leaveType.${request.type}`)}
          {request.attachment ? (
            <AttachmentLink requestId={request.id} attachment={request.attachment} size="caption" />
          ) : null}
        </span>
      </span>
    </TableCell>
  );
}

function RequestRow({ request }: { request: RequestSummary }) {
  const { t } = useTranslation('leave');
  const { locale } = useLocale();
  const navigate = useNavigate();
  const target = { to: '/requests/$requestId', params: { requestId: request.id } } as const;
  return (
    <TableRow clickable onClick={() => void navigate(target)}>
      <TableCell card="title">
        <Link
          {...target}
          dir="ltr"
          className="tap inline-block font-bold whitespace-nowrap text-inherit no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {request.code}
        </Link>
      </TableCell>
      <TypeCell request={request} />
      <TableCell label={t('columnPeriod')} className="whitespace-nowrap">
        {formatDateRange(request.from, request.to, locale)}
      </TableCell>
      <TableCell label={t('columnDays')}>{request.days}</TableCell>
      <TableCell label={t('columnSubmitted')}>
        {request.submittedAt ? formatShortDate(new Date(request.submittedAt), locale) : NO_VALUE}
      </TableCell>
      <TableCell label={t('columnStatus')}>
        <RequestStatusBadge status={request.status} />
      </TableCell>
      <TableCell card="end" className="text-ink-muted">
        <Icon icon={ChevronRight} directional />
      </TableCell>
    </TableRow>
  );
}

export function RequestsTable({ requests }: { requests?: readonly RequestSummary[] }) {
  return (
    <TableWrap aria-busy={requests ? undefined : true} className={TABLE_EDGE_INSET}>
      <ResponsiveTable>
        <TableHeader />
        <tbody>
          {requests
            ? requests.map((request) => <RequestRow key={request.id} request={request} />)
            : Array.from({ length: LOADING_ROWS }, (_, index) => (
                <TableSkeletonRow key={index} columns={LOADING_BARS} />
              ))}
        </tbody>
      </ResponsiveTable>
    </TableWrap>
  );
}
