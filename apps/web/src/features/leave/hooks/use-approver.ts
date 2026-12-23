// How a request's approver is named everywhere: the line manager, the only admin, "Company admins", or nobody when it
// is approved by itself.
import type { LeaveApprover } from '@hrflow/shared';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { notify } from '@/components/ui/toast';

export function useApproverName() {
  const { t } = useTranslation('leave');
  const { locale } = useLocale();
  return (approver: LeaveApprover | null) => approver?.person?.name[locale] ?? t('companyAdmins');
}

/** The toast after sending: who has it now, or that it is approved already. */
export function useSentToast() {
  const { t } = useTranslation('leave');
  const nameOf = useApproverName();
  return (approver: LeaveApprover | null) => {
    if (approver?.kind === 'automatic') notify.success(t('autoApprovedToast'), t('autoApproved'));
    else notify.success(t('submittedToast'), t('submittedDetail', { name: nameOf(approver) }));
  };
}
