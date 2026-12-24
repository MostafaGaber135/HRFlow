// What can be done with a run: calculate again, send to review, back to draft, approve (with everything worth a second
// look listed first), delete a draft, and the Excel summary for the accountant.
import type { PayrollRun } from '@hrflow/shared';
import { useNavigate } from '@tanstack/react-router';
import { ArrowDownToLine, Check, Lock, RefreshCw, Trash2, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Icon } from '@/components/ui/icon';
import { notify } from '@/components/ui/toast';
import { formatMonthYear } from '@/lib/calendar-format';
import { useErrorText } from '@/lib/use-error-text';
import { useDeleteRun, useExportRun } from '../api/payroll-api';
import { useRunChange } from '../hooks/use-change';
import { undecidedDays } from '../run-notes';
import { Money } from './money';

function ExportButton({ run }: { run: PayrollRun }) {
  const { t } = useTranslation('payroll');
  const { locale } = useLocale();
  const errorText = useErrorText();
  const exporting = useExportRun();
  return (
    <Button
      variant="outline"
      disabled={exporting.isPending}
      onClick={() => {
        exporting.mutate(
          { run, locale },
          {
            onSuccess: () => {
              notify.success(t('fileReady'));
            },
            onError: (error) => {
              notify.danger(errorText(error));
            },
          },
        );
      }}
    >
      <Icon icon={ArrowDownToLine} />
      Excel
    </Button>
  );
}

function ApproveButton({ run }: { run: PayrollRun }) {
  const { t } = useTranslation(['payroll', 'common']);
  const { locale } = useLocale();
  const [asking, setAsking] = useState(false);
  const { change, pending } = useRunChange(run.id);
  const warned = run.payslips.filter(({ snapshot }) => snapshot.warnings.length > 0).length;
  const missing = run.withoutSalary.length;
  return (
    <>
      <Button
        disabled={pending || run.outdated || !run.monthEnded || undecidedDays(run) > 0}
        onClick={() => {
          setAsking(true);
        }}
      >
        <Icon icon={Check} />
        {t('approve')}
      </Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        icon={Lock}
        title={t('approveTitle', { month: formatMonthYear(run.month, locale) })}
        description={
          <span className="grid gap-2">
            <span>{t('approveBody')}</span>
            <span>
              {t('approveTotals', { count: run.totals.people })}{' '}
              <Money piasters={run.totals.netPiasters} className="font-semibold text-ink" />
            </span>
            {warned > 0 ? (
              <b className="text-danger">{t('approveWarned', { count: warned })}</b>
            ) : null}
            {missing > 0 ? (
              <b className="text-danger">{t('approveMissing', { count: missing })}</b>
            ) : null}
          </span>
        }
        cancelLabel={t('common:cancel')}
        confirmLabel={t('approve')}
        onConfirm={() => {
          change({ action: 'approve', body: { confirm: true } }, undefined, t('approvedToast'));
        }}
      />
    </>
  );
}

function DeleteButton({ run }: { run: PayrollRun }) {
  const { t } = useTranslation(['payroll', 'common']);
  const errorText = useErrorText();
  const navigate = useNavigate();
  const [asking, setAsking] = useState(false);
  const remove = useDeleteRun(run.id);
  return (
    <>
      <Button
        variant="ghost"
        disabled={remove.isPending}
        onClick={() => {
          setAsking(true);
        }}
      >
        <Icon icon={Trash2} />
        {t('deleteDraft')}
      </Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        icon={Trash2}
        title={t('deleteTitle')}
        description={t('deleteBody')}
        cancelLabel={t('common:cancel')}
        confirmLabel={t('deleteDraft')}
        confirmVariant="destructive"
        onConfirm={() => {
          remove.mutate(undefined, {
            onSuccess: () => {
              notify.success(t('deletedToast'));
              void navigate({ to: '/admin/payroll' });
            },
            onError: (error) => {
              notify.danger(errorText(error));
            },
          });
        }}
      />
    </>
  );
}

function DraftActions({ run }: { run: PayrollRun }) {
  const { t } = useTranslation('payroll');
  const { change, pending } = useRunChange(run.id);
  return (
    <>
      <DeleteButton run={run} />
      <Button
        variant="outline"
        disabled={pending}
        onClick={() => {
          change({ action: 'recalculate' }, undefined, t('recalculatedToast'));
        }}
      >
        <Icon icon={RefreshCw} />
        {t('recalculate')}
      </Button>
      <Button
        disabled={pending || run.outdated || undecidedDays(run) > 0}
        onClick={() => {
          change({ action: 'review' }, undefined, t('reviewToast'));
        }}
      >
        {t('sendToReview')}
      </Button>
    </>
  );
}

function ReviewActions({ run }: { run: PayrollRun }) {
  const { t } = useTranslation('payroll');
  const { change, pending } = useRunChange(run.id);
  return (
    <>
      <Button
        variant="outline"
        disabled={pending}
        onClick={() => {
          change({ action: 'reopen' }, undefined, t('reopenedToast'));
        }}
      >
        <Icon icon={Undo2} directional />
        {t('backToDraft')}
      </Button>
      <ApproveButton run={run} />
    </>
  );
}

export function RunActions({ run, canChange }: { run: PayrollRun; canChange: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      <ExportButton run={run} />
      {canChange && run.status === 'draft' ? <DraftActions run={run} /> : null}
      {canChange && run.status === 'review' ? <ReviewActions run={run} /> : null}
    </div>
  );
}
