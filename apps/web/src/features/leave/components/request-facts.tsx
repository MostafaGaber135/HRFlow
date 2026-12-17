// "Request details" as two columns of label and value (one on phones). The attachment opens in a viewer with
// preview, a new tab and download, fetched through the API with the session.
import type { LeaveRequestDetail } from '@hrflow/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Avatar } from '@/components/ui/avatar';
import { formatDateRange, formatDays } from '@/lib/calendar-format';
import { AttachmentLink } from './attachment-link';

const NO_VALUE = '—';
function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid items-center gap-0.5">
      <dt className="text-body-sm leading-[inherit] text-ink-muted">{label}</dt>
      <dd className="m-0 min-w-0 font-semibold wrap-anywhere">{children}</dd>
    </div>
  );
}

export function RequestFacts({ request }: { request: LeaveRequestDetail }) {
  const { t } = useTranslation(['leave', 'attendance']);
  const { locale } = useLocale();
  const { employee, lineManager, type, from, to, days } = request;
  const name = employee.name[locale];
  return (
    <dl className="m-0 grid grid-cols-2 gap-x-6 gap-y-4 max-phone:grid-cols-1">
      <Fact label={t('columnEmployee')}>
        <span className="flex items-center gap-2">
          <Avatar name={name} seed={employee.id} size="xs" />
          <b>{name}</b>
        </span>
      </Fact>
      <Fact label={t('department')}>{employee.department?.[locale] ?? NO_VALUE}</Fact>
      <Fact label={t('type')}>{t(`attendance:leaveType.${type}`)}</Fact>
      <Fact label={t('columnPeriod')}>
        {formatDateRange(from, to, locale)} · {formatDays(days, locale)}
      </Fact>
      <Fact label={t('reason')}>
        <span dir="auto">{request.reason}</span>
      </Fact>
      <Fact label={t('attachment')}>
        {request.attachment ? (
          <AttachmentLink requestId={request.id} attachment={request.attachment} />
        ) : (
          NO_VALUE
        )}
      </Fact>
      <Fact label={t('lineManager')}>{lineManager?.name[locale] ?? NO_VALUE}</Fact>
    </dl>
  );
}
