// Screen 05, New leave request (lv.req): the form beside a live balance preview. Submitting opens the new
// request; saving a draft returns to My requests. A draft is edited on the same form (/requests/$requestId/edit).
import type { LeaveFormOptions, LeaveRequestDetail } from '@hrflow/shared';
import { Navigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { LeaveReminders } from '@/components/hr/leave-reminders';
import { LoadError } from '@/components/hr/load-error';
import { PageHeader } from '@/components/hr/page-header';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useLeaveFormOptions, useLeaveRequest } from '../api/leave-api';
import { BalancePreview } from '../components/balance-preview';
import { LeaveForm } from '../components/leave-form';
import { useLeaveForm } from '../hooks/use-leave-form';

function LoadedLeave({
  options,
  draft,
}: {
  options: LeaveFormOptions;
  draft?: LeaveRequestDetail;
}) {
  const form = useLeaveForm(options, draft);
  return (
    <div className="grid grid-cols-12 items-start gap-5 max-phone:gap-3.5">
      <LeaveReminders
        className="col-span-12"
        warnings={options.warnings}
        toSettle={options.toSettle}
      />
      <div className="col-span-8 max-wide:col-span-12">
        <LeaveForm form={form} options={options} />
      </div>
      <div className="col-span-4 h-full max-wide:col-span-12">
        <BalancePreview
          type={form.type}
          period={form.period}
          options={options}
          refusal={form.datesError}
        />
      </div>
    </div>
  );
}

function FormError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation('leave');
  return (
    <Card>
      <LoadError
        title={t('errorTitle')}
        body={t('errorBody')}
        retryLabel={t('retry')}
        onRetry={onRetry}
      />
    </Card>
  );
}

function NewForm() {
  const options = useLeaveFormOptions();
  if (options.isPending) return <Skeleton className="h-96 w-full" />;
  if (options.isSuccess) return <LoadedLeave options={options.data} />;
  return <FormError onRetry={() => void options.refetch()} />;
}

/** Only your own draft can be edited; any other request opens on its own page. */
function DraftForm({ requestId }: { requestId: string }) {
  const options = useLeaveFormOptions();
  const request = useLeaveRequest(requestId);
  if (options.isPending || request.isPending) return <Skeleton className="h-96 w-full" />;
  if (!options.isSuccess) return <FormError onRetry={() => void options.refetch()} />;
  if (!request.data?.viewer.canSubmit)
    return <Navigate to="/requests/$requestId" params={{ requestId }} replace />;
  return <LoadedLeave options={options.data} draft={request.data} />;
}

/** Says where the request goes, as the server routes it; blank until that is known. */
function useSubtitle(): string {
  const { t } = useTranslation('leave');
  const approver = useLeaveFormOptions().data?.approver;
  return approver ? t(`newSubtitle.${approver.kind}`) : '\u00a0';
}

export function EditLeavePage({ requestId }: { requestId: string }) {
  const { t } = useTranslation('leave');
  return (
    <div className="mx-auto max-w-narrow">
      <PageHeader title={t('editTitle')} subtitle={useSubtitle()} />
      <DraftForm key={requestId} requestId={requestId} />
    </div>
  );
}

export function NewLeavePage() {
  const { t } = useTranslation('leave');
  return (
    <div className="mx-auto max-w-narrow">
      <PageHeader title={t('newTitle')} subtitle={useSubtitle()} />
      <NewForm />
    </div>
  );
}
