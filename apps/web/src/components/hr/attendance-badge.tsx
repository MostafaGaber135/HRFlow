// A day's attendance status as a badge (design "AS" map): present, late, absent, on leave, not checked in;
// weekends and holidays get a plain neutral badge. `label` overrides the words (home says "لم تسجل بعد").
import type { DayStatus } from '@hrflow/shared';
import { Check, Clock, Send, X, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge, type BadgeTone } from '@/components/ui/badge';

const STYLE: Record<DayStatus, { tone: BadgeTone; icon?: LucideIcon }> = {
  present: { tone: 'success', icon: Check },
  late: { tone: 'warning', icon: Clock },
  absent: { tone: 'danger', icon: X },
  leave: { tone: 'info', icon: Send },
  none: { tone: 'neutral', icon: Clock },
  weekend: { tone: 'neutral' },
  holiday: { tone: 'neutral' },
};

export function AttendanceBadge({ status, label }: { status: DayStatus; label?: string }) {
  const { t } = useTranslation('attendance');
  const style = STYLE[status];
  return (
    <Badge tone={style.tone} icon={style.icon}>
      {label ?? t(`status.${status}`)}
    </Badge>
  );
}
