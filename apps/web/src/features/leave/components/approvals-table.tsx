// Pending approvals table: who asks, for what, what it does to their balance, why, a comment and the two decisions, all in one row. The person
// opens the full request.
import { MAX_COMMENT_LENGTH, type PendingApprovals } from '@hrflow/shared';
import { Link } from '@tanstack/react-router';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Avatar } from '@/components/ui/avatar';
import { Input } from '@/components/ui/input';
import {
  ResponsiveTable,
  TableCell,
  TableHead,
  TableRow,
  TableSkeletonRow,
  TableWrap,
  TABLE_EDGE_INSET,
} from '@/components/ui/table';
import { useIsDemo } from '@/features/demo/use-is-demo';
import { formatDateRange } from '@/lib/calendar-format';
import { cn } from '@/lib/cn';
import { useApproverName } from '../hooks/use-approver';
import { useDecision, type Decision, type LastActed } from '../hooks/use-decision';
import { AttachmentLink } from './attachment-link';
import { ImpactCell } from './balance-change';
import { DecisionButtons } from './decision-buttons';
import { LateNoticeBadge } from './notice-period';

type PendingRequest = PendingApprovals['items'][number];

/** Seven columns fit a laptop screen with both decisions in sight. */
const NARROW_CELLS = 'phone:[&_td]:px-3 phone:[&_th]:px-3';
/** Browsers make a text box wider on Linux than on Windows. The column asks for the same room on both (it still grows on
 *  a wide screen), or the leave names beside it wrap on one of them. */
const COMMENT_COLUMN = 'min-w-50 max-w-60.25 cards:max-w-none';
const LOADING_ROWS = 4;
const LOADING_BARS = [
  { barClassName: 'w-27.5', withAvatar: true },
  ...['w-20', 'w-5', 'w-20', 'w-27.5', 'w-37.5', 'w-37.5'].map((barClassName) => ({
    barClassName,
  })),
];

function TableHeader() {
  const { t } = useTranslation('leave');
  const isDemo = useIsDemo();
  return (
    <thead>
      <TableRow>
        <TableHead>{t('columnEmployee')}</TableHead>
        <TableHead>{t('columnRequest')}</TableHead>
        <TableHead>{t('columnDays')}</TableHead>
        <TableHead>{t('columnImpact')}</TableHead>
        <TableHead>{t('columnReason')}</TableHead>
        {isDemo ? null : <TableHead>{t('columnComment')}</TableHead>}
        <TableHead>{t('columnAction')}</TableHead>
      </TableRow>
    </thead>
  );
}

function PersonLink({ request }: { request: PendingRequest }) {
  const { t } = useTranslation(['common', 'leave']);
  const { locale } = useLocale();
  const nameOf = useApproverName();
  const name = request.employee.name[locale];
  return (
    <Link
      to="/approvals/$requestId"
      params={{ requestId: request.id }}
      className="group tap flex items-center gap-2.5 text-[0.833313rem] text-inherit no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <Avatar name={name} seed={request.employee.id} />
      <span className="grid leading-[1.35]">
        <b className="group-hover:underline">{name}</b>
        <small className="text-(length:--text-caption) text-ink-muted">
          {request.employee.department?.[locale] ?? t('noDepartment')}
        </small>
        {request.awaitsYou ? null : (
          <small className="text-(length:--text-caption) text-ink-muted">
            {t('leave:awaitsOther', { name: nameOf(request.approver) })}
          </small>
        )}
      </span>
    </Link>
  );
}

function ReasonCell({ request }: { request: PendingRequest }) {
  const { t } = useTranslation('leave');
  return (
    <TableCell card="wide" label={t('columnReason')}>
      {/* The box sits at the start of the cell; inside it the text keeps its own direction, so a long Arabic
          reason is cut at its end, not its beginning. */}
      <div className="grid max-w-40 justify-items-start">
        <span dir="auto" title={request.reason} className="max-w-full truncate">
          {request.reason}
        </span>
      </div>
      {request.attachment ? (
        <AttachmentLink requestId={request.id} attachment={request.attachment} size="caption" />
      ) : null}
    </TableCell>
  );
}

function CommentCell({ decision }: { decision: Decision }) {
  const { t } = useTranslation('leave');
  const errorId = useId();
  const { comment, error, setComment } = decision;
  return (
    <TableCell card="wide" className={COMMENT_COLUMN}>
      <Input
        className="h-8.5 coarse:h-11"
        value={comment}
        maxLength={MAX_COMMENT_LENGTH}
        placeholder={t('commentToReject')}
        aria-label={t('columnComment')}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => {
          setComment(event.target.value);
        }}
      />
      {error ? (
        <span id={errorId} role="alert" className="text-caption text-danger">
          {error}
        </span>
      ) : null}
    </TableCell>
  );
}

function ApprovalRow({ request, lastActed }: { request: PendingRequest; lastActed: LastActed }) {
  const { t } = useTranslation(['attendance', 'leave']);
  const { locale } = useLocale();
  const decision = useDecision(request, lastActed);
  const isDemo = useIsDemo();
  return (
    <TableRow>
      <TableCell card="title">
        <PersonLink request={request} />
      </TableCell>
      <TableCell label={t('leave:columnRequest')}>
        <div className="font-semibold">{t(`leaveType.${request.type}`)}</div>
        <div className="text-caption font-normal text-ink-muted">
          {formatDateRange(request.from, request.to, locale)}
        </div>
        {request.lateNotice ? <LateNoticeBadge /> : null}
      </TableCell>
      <TableCell label={t('leave:columnDays')}>{request.days}</TableCell>
      <TableCell label={t('leave:columnImpact')}>
        <ImpactCell impact={request.balanceImpact} />
      </TableCell>
      <ReasonCell request={request} />
      {isDemo ? null : <CommentCell decision={decision} />}
      <TableCell card="wide">
        <div className="flex items-center gap-2 cards:flex-wrap">
          <DecisionButtons decision={decision} size="sm" />
        </div>
      </TableCell>
    </TableRow>
  );
}

export function ApprovalsTable({ requests }: { requests?: readonly PendingRequest[] }) {
  const [lastActedId, setLastActedId] = useState<string>();
  const lastActed = { id: lastActedId, set: setLastActedId };
  const loadingBars = useIsDemo() ? LOADING_BARS.slice(0, -1) : LOADING_BARS;
  return (
    <TableWrap
      manyColumns
      aria-busy={requests ? undefined : true}
      className={cn(TABLE_EDGE_INSET, NARROW_CELLS)}
    >
      <ResponsiveTable>
        <TableHeader />
        <tbody>
          {requests
            ? requests.map((request) => (
                <ApprovalRow key={request.id} request={request} lastActed={lastActed} />
              ))
            : Array.from({ length: LOADING_ROWS }, (_, index) => (
                <TableSkeletonRow key={index} columns={loadingBars} />
              ))}
        </tbody>
      </ResponsiveTable>
    </TableWrap>
  );
}
