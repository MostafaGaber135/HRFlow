// Screen 13, Request details, opened from My requests or Approvals: workflow, facts, comments, the decision (or
// status) card, what approving does to the balance (annual and casual requests) and the audit history. "Back" returns to the list it was opened from.
import type { BalanceImpact, LeaveRequestDetail } from '@hrflow/shared';
import { Link, Navigate } from '@tanstack/react-router';
import { ChevronLeft, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { EmptyState } from '@/components/hr/empty-state';
import { LoadError } from '@/components/hr/load-error';
import { PageHeader } from '@/components/hr/page-header';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { useIsSelf } from '@/features/employees/hooks/use-is-self';
import { formatDate } from '@/lib/format';
import { errorKey } from '@/lib/known-error';
import { useLeaveRequest } from '../api/leave-api';
import { AuditHistory } from '../components/audit-history';
import { ImpactLines } from '../components/balance-change';
import { LateNoticeBadge } from '../components/notice-period';
import { RequestComments } from '../components/request-comments';
import { RequestDecision } from '../components/request-decision';
import { RequestFacts } from '../components/request-facts';
import { RequestStatusBadge } from '../components/request-status-badge';
import { WorkflowStepper } from '../components/workflow-stepper';

export type RequestListPath = '/requests' | '/approvals';

const COLUMN_CLASS = 'grid content-start gap-5 max-wide:col-span-12 max-phone:gap-3.5';

function DetailHeader({ request }: { request: LeaveRequestDetail }) {
  const { t } = useTranslation('attendance');
  const { locale } = useLocale();
  return (
    <PageHeader
      title={
        <>
          {t(`leaveType.${request.type}`)}{' '}
          <span dir="ltr" className="font-medium text-ink-muted">
            · {request.code}
          </span>
        </>
      }
      subtitle={`${request.employee.name[locale]} · ${formatDate(new Date(request.createdAt), locale)}`}
      action={
        <span className="flex flex-wrap gap-2">
          {request.lateNotice ? <LateNoticeBadge /> : null}
          <RequestStatusBadge status={request.status} />
        </span>
      }
    />
  );
}

/** The person and the approver see the same figures: what approving does to the balance it is taken from. */
function ImpactCard({ impact }: { impact: BalanceImpact[] }) {
  const { t } = useTranslation('leave');
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-card-title">{t('change.impactTitle')}</CardTitle>
      </CardHeader>
      <CardBody>
        <ImpactLines impact={impact} />
      </CardBody>
    </Card>
  );
}

function RequestDetail({ request }: { request: LeaveRequestDetail }) {
  const { t } = useTranslation('leave');
  return (
    <>
      <DetailHeader request={request} />
      <div className="grid grid-cols-12 gap-5 max-phone:gap-3.5">
        <div className={`col-span-8 ${COLUMN_CLASS}`}>
          <Card>
            <CardHeader>
              <CardTitle className="text-card-title">{t('workflow')}</CardTitle>
            </CardHeader>
            <CardBody>
              <WorkflowStepper request={request} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-card-title">{t('detailTitle')}</CardTitle>
            </CardHeader>
            <CardBody>
              <RequestFacts request={request} />
            </CardBody>
          </Card>
          <RequestComments request={request} />
        </div>
        <div className={`col-span-4 ${COLUMN_CLASS}`}>
          <RequestDecision request={request} />
          {request.balanceImpact.length > 0 ? <ImpactCard impact={request.balanceImpact} /> : null}
          <AuditHistory history={request.history} />
        </div>
      </div>
    </>
  );
}

interface RequestDetailPageProps {
  requestId: string;
  list: RequestListPath;
}

/** Opened by a link that names the wrong list: your own request belongs to My requests, anyone else's to Approvals,
 *  so the menu highlights the right one and Back returns to it. */
function LoadedRequest({ requestId, list }: RequestDetailPageProps) {
  const { t } = useTranslation('leave');
  const isSelf = useIsSelf();
  const query = useLeaveRequest(requestId);
  if (query.isPending) return <Skeleton className="h-96 w-full" />;
  if (query.isSuccess) {
    const own = isSelf(query.data.employee.id);
    if (own && list !== '/requests')
      return <Navigate to="/requests/$requestId" params={{ requestId }} replace />;
    if (!own && list !== '/approvals')
      return <Navigate to="/approvals/$requestId" params={{ requestId }} replace />;
    return <RequestDetail request={query.data} />;
  }
  return (
    <Card>
      {errorKey(query.error) === 'NOT_FOUND' ? (
        <EmptyState icon={Search} title={t('notFoundTitle')} description={t('notFoundBody')} />
      ) : (
        <LoadError
          title={t('errorTitle')}
          body={t('errorBody')}
          retryLabel={t('retry')}
          onRetry={() => void query.refetch()}
        />
      )}
    </Card>
  );
}

export function RequestDetailPage({ requestId, list }: RequestDetailPageProps) {
  const { t } = useTranslation('leave');
  return (
    <>
      <Link
        to={list}
        className="tap mb-3 inline-flex items-center gap-1.5 text-[0.8125rem] leading-[normal] font-semibold text-primary no-underline hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <Icon icon={ChevronLeft} directional />
        {t('back')}
      </Link>
      <LoadedRequest key={requestId} requestId={requestId} list={list} />
    </>
  );
}
