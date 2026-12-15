// The Approve and Reject pair, shared by the approvals table (small) and the request page (full width).
import { Check, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import type { Decision } from '../hooks/use-decision';

interface DecisionButtonsProps {
  decision: Decision;
  size: 'sm' | 'md';
  className?: string;
}

export function DecisionButtons({ decision, size, className }: DecisionButtonsProps) {
  const { t } = useTranslation('leave');
  return (
    <>
      <Button
        variant="success"
        size={size}
        className={className}
        disabled={decision.pending}
        onClick={decision.approve}
      >
        <Icon icon={Check} />
        {t('approve')}
      </Button>
      <Button
        variant="destructive-soft"
        size={size}
        className={className}
        disabled={decision.pending}
        onClick={decision.reject}
      >
        <Icon icon={X} />
        {t('reject')}
      </Button>
    </>
  );
}
