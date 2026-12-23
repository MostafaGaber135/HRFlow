// A leave request's status as a badge: draft grey, pending amber, approved teal, rejected red, withdrawn grey.
import type { RequestStatus } from '@hrflow/shared';
import { useTranslation } from 'react-i18next';
import { REQUEST_STATUS_TONE } from '@/components/hr/recent-requests';
import { Badge } from '@/components/ui/badge';

export function RequestStatusBadge({ status }: { status: RequestStatus }) {
  const { t } = useTranslation('attendance');
  return <Badge tone={REQUEST_STATUS_TONE[status]}>{t(`requestStatus.${status}`)}</Badge>;
}
