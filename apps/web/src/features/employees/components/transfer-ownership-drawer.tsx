// "Transfer ownership" of the company to another admin: what it means, then the owner's password and a mailed code.
// <TransferOwnershipDrawer to={employee | null} onClose={…} />; closed while `to` is null.
import type { EmployeeRow } from '@hrflow/shared';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { notify } from '@/components/ui/toast';
import { StepUpDrawer } from '@/features/profile/components/step-up-drawer';
import { useTransferOwnership } from '../api/employees-api';

interface TransferOwnershipDrawerProps {
  to: EmployeeRow | null;
  onClose: () => void;
}

export function TransferOwnershipDrawer({ to, onClose }: TransferOwnershipDrawerProps) {
  const { t } = useTranslation('employees');
  const { locale } = useLocale();
  const transfer = useTransferOwnership();
  if (!to) return null;
  const name = to.name[locale];
  return (
    <StepUpDrawer
      action="transfer_ownership"
      title={t('transferTitle', { name })}
      intro={<p className="m-0">{t('transferBody', { name })}</p>}
      onClose={onClose}
      perform={async (proof) => {
        await transfer(to.id, proof);
        notify.success(t('transferred'), name);
        onClose();
      }}
    />
  );
}
