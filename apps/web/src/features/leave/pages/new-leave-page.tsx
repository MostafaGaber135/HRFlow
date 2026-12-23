// Screen 05, New leave request (lv.req): the form beside a live balance preview. Submitting opens the new
// request; saving a draft returns to My requests.
import type { LeaveFormOptions } from '@hrflow/shared';
import { useTranslation } from 'react-i18next';
import { LeaveReminders } from '@/components/hr/leave-reminders';
import { LoadError } from '@/components/hr/load-error';
import { PageHeader } from '@/components/hr/page-header';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useLeaveFormOptions } from '../api/leave-api';
import { BalancePreview } from '../components/balance-preview';
import { LeaveForm } from '../components/leave-form';
import { useLeaveForm } from '../hooks/use-leave-form';

function NewLeave({ options }: { options: LeaveFormOptions }) {
  const form = useLeaveForm(options);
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
        <BalancePreview type={form.type} period={form.period} options={options} />
      </div>
    </div>
  );
}

function LoadedForm() {
  const { t } = useTranslation('leave');
  const options = useLeaveFormOptions();
  if (options.isPending) return <Skeleton className="h-96 w-full" />;
  if (options.isSuccess) return <NewLeave options={options.data} />;
  return (
    <Card>
      <LoadError
        title={t('errorTitle')}
        body={t('errorBody')}
        retryLabel={t('retry')}
        onRetry={() => void options.refetch()}
      />
    </Card>
  );
}

/** Says where the request goes, as the server routes it; blank until that is known. */
function useSubtitle(): string {
  const { t } = useTranslation('leave');
  const approver = useLeaveFormOptions().data?.approver;
  return approver ? t(`newSubtitle.${approver.kind}`) : '\u00a0';
}

export function NewLeavePage() {
  const { t } = useTranslation('leave');
  return (
    <div className="mx-auto max-w-narrow">
      <PageHeader title={t('newTitle')} subtitle={useSubtitle()} />
      <LoadedForm />
    </div>
  );
}
