// Taking your own request back, always after a question: a draft is deleted with its file, a pending request stays in
// My requests as withdrawn.
import type { LeaveRequestDetail } from '@hrflow/shared';
import { useNavigate } from '@tanstack/react-router';
import { Trash2, Undo2, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Icon } from '@/components/ui/icon';
import { notify } from '@/components/ui/toast';
import { useErrorText } from '@/lib/use-error-text';
import { useDiscardDraft, useWithdrawRequest } from '../api/leave-api';

interface RemovalButtonProps {
  icon: LucideIcon;
  copy: 'withdraw' | 'discard';
  code: string;
  pending: boolean;
  onConfirm: () => void;
}

function RemovalButton({ icon, copy, code, pending, onConfirm }: RemovalButtonProps) {
  const { t } = useTranslation('leave');
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="outline"
        disabled={pending}
        onClick={() => {
          setOpen(true);
        }}
      >
        <Icon icon={icon} />
        {t(`${copy}.action`)}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        icon={icon}
        title={t(`${copy}.title`, { code })}
        description={t(`${copy}.body`)}
        cancelLabel={t(`${copy}.keep`)}
        confirmLabel={t(`${copy}.action`)}
        confirmVariant="destructive"
        onConfirm={onConfirm}
      />
    </>
  );
}

export function WithdrawRequest({ request }: { request: LeaveRequestDetail }) {
  const { t } = useTranslation('leave');
  const errorText = useErrorText();
  const withdraw = useWithdrawRequest();
  return (
    <RemovalButton
      icon={Undo2}
      copy="withdraw"
      code={request.code}
      pending={withdraw.isPending}
      onConfirm={() => {
        withdraw.mutate(request.id, {
          onSuccess: () => {
            notify.success(t('withdraw.done'));
          },
          onError: (error) => {
            notify.danger(errorText(error));
          },
        });
      }}
    />
  );
}

export function DiscardDraft({ request }: { request: LeaveRequestDetail }) {
  const { t } = useTranslation('leave');
  const errorText = useErrorText();
  const navigate = useNavigate();
  const discard = useDiscardDraft();
  return (
    <RemovalButton
      icon={Trash2}
      copy="discard"
      code={request.code}
      pending={discard.isPending}
      onConfirm={() => {
        discard.mutate(request.id, {
          onSuccess: () => {
            notify.success(t('discard.done'));
            void navigate({ to: '/requests' });
          },
          onError: (error) => {
            notify.danger(errorText(error));
          },
        });
      }}
    />
  );
}
