// "Resend invite" and "Cancel invite" in an invited person's row menu. Cancelling asks first, because it
// removes the person from the list; resending says that the older link stopped working.
import type { EmployeeRow } from '@hrflow/shared';
import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { notify } from '@/components/ui/toast';
import { ApiRequestError } from '@/lib/api-client';
import { useCancelInvite, useResendInvite } from '../api/employees-api';

const KNOWN_ERRORS = ['FORBIDDEN', 'RATE_LIMITED', 'NETWORK', 'NOT_FOUND'] as const;

function useShowError() {
  const { t } = useTranslation('errors');
  return (error: unknown) => {
    const code = error instanceof ApiRequestError ? error.code : undefined;
    notify.danger(t(KNOWN_ERRORS.find((known) => known === code) ?? 'GENERIC'));
  };
}

export function useInviteActions() {
  const { t } = useTranslation('employees');
  const { locale } = useLocale();
  const resend = useResendInvite();
  const cancel = useCancelInvite();
  const showError = useShowError();
  const [cancelling, setCancelling] = useState<EmployeeRow | null>(null);
  const onResendInvite = (employee: EmployeeRow) => {
    resend.mutate(employee.id, {
      onSuccess: () => notify.success(t('inviteResent'), employee.name[locale]),
      onError: showError,
    });
  };
  const confirmCancel = () => {
    const employee = cancelling;
    setCancelling(null);
    if (!employee) return;
    cancel.mutate(employee.id, {
      onSuccess: () => notify.success(t('inviteCancelled'), employee.name[locale]),
      onError: showError,
    });
  };
  return {
    onResendInvite,
    onCancelInvite: setCancelling,
    cancelling,
    setCancelling,
    confirmCancel,
  };
}

export function CancelInviteDialog({ actions }: { actions: ReturnType<typeof useInviteActions> }) {
  const { t } = useTranslation('employees');
  const { locale } = useLocale();
  return (
    <ConfirmDialog
      open={actions.cancelling !== null}
      onOpenChange={(open) => {
        if (!open) actions.setCancelling(null);
      }}
      icon={TriangleAlert}
      title={t('cancelInviteTitle', { name: actions.cancelling?.name[locale] ?? '' })}
      description={t('cancelInviteBody')}
      cancelLabel={t('keepInvite')}
      confirmLabel={t('cancelInvite')}
      confirmVariant="destructive"
      onConfirm={actions.confirmCancel}
    />
  );
}
