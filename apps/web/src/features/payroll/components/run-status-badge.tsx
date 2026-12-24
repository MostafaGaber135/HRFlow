// Where a month's run stands: draft, review or approved (locked).
import type { PayrollStatus } from '@hrflow/shared';
import { Eye, Lock, Pencil, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge, type BadgeTone } from '@/components/ui/badge';

const LOOK: Record<PayrollStatus, { tone: BadgeTone; icon: LucideIcon }> = {
  draft: { tone: 'neutral', icon: Pencil },
  review: { tone: 'info', icon: Eye },
  approved: { tone: 'success', icon: Lock },
};

export function RunStatusBadge({ status }: { status: PayrollStatus }) {
  const { t } = useTranslation('payroll');
  return <Badge {...LOOK[status]}>{t(`status.${status}`)}</Badge>;
}
