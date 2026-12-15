// "Request details" as two columns of label and value (one on phones). An uploaded attachment downloads through
// the API; a seeded one is only a name.
import type { LeaveRequestDetail } from '@hrflow/shared';
import { Paperclip } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Avatar } from '@/components/ui/avatar';
import { Icon } from '@/components/ui/icon';
import { notify } from '@/components/ui/toast';
import { formatDateRange, formatDays } from '@/lib/calendar-format';
import { errorKey } from '@/lib/known-error';
import { downloadAttachment } from '../api/leave-api';

const NO_VALUE = '—';
const FILE_CLASS =
  'flex items-center gap-1.5 border-0 bg-transparent p-0 text-start text-ui leading-[inherit] font-semibold text-primary';

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid items-center gap-0.5">
      <dt className="text-body-sm leading-[inherit] text-ink-muted">{label}</dt>
      <dd className="m-0 min-w-0 font-semibold wrap-anywhere">{children}</dd>
    </div>
  );
}

function Attachment({ request }: { request: LeaveRequestDetail }) {
  const { t } = useTranslation(['leave', 'errors']);
  const { attachment, id } = request;
  if (!attachment) return NO_VALUE;
  const content = (
    <>
      <Icon icon={Paperclip} />
      <span dir="ltr">{attachment.name}</span>
    </>
  );
  if (!attachment.downloadable) return <span className={FILE_CLASS}>{content}</span>;
  const download = () => {
    downloadAttachment(id, attachment.name).catch((error: unknown) => {
      notify.danger(t(`errors:${errorKey(error)}`));
    });
  };
  return (
    <button
      type="button"
      aria-label={t('downloadAttachment', { name: attachment.name })}
      onClick={download}
      className={`${FILE_CLASS} cursor-pointer hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring`}
    >
      {content}
    </button>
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
        <Attachment request={request} />
      </Fact>
      <Fact label={t('lineManager')}>{lineManager?.name[locale] ?? NO_VALUE}</Fact>
    </dl>
  );
}
