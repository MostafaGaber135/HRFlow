// The company's notice period for a leave type, in words that follow its settings, and the warning for a request that
// comes after it. A late request can still be sent. These are the company's own periods, never called legal rules.
import {
  isLateNotice,
  noticePeriodOf,
  type IsoDate,
  type LeaveFormOptions,
  type LeavePolicy,
  type LeaveTypeKey,
} from '@hrflow/shared';
import { AlarmClock, CalendarClock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Note } from '@/components/ui/note';

type NoticePolicy = Pick<LeavePolicy, 'notice'>;
const TYPES_WITH_NOTICE: readonly LeaveTypeKey[] = ['annual', 'casual', 'sick'];

/** "Send the request at least 7 days before the leave starts"; null for a type without a notice period. */
function useNoticeText() {
  const { t } = useTranslation('leave');
  return (type: LeaveTypeKey, policy: NoticePolicy): string | null => {
    const period = noticePeriodOf(type, policy);
    if (!period) return null;
    const { kind, days } = period;
    if (days === 0) return t(kind === 'before' ? 'notice.sameDay' : 'notice.firstDay');
    return t(kind === 'before' ? 'noticeBefore' : 'noticeAfter', { count: days });
  };
}

/** In the request form: the period of the chosen type, then a warning once the chosen start is too close. */
export function NoticeNote({
  type,
  from,
  options,
}: {
  type: LeaveTypeKey;
  from: IsoDate;
  options: LeaveFormOptions;
}) {
  const { t } = useTranslation('leave');
  const text = useNoticeText()(type, options.policy);
  if (!text) return null;
  const late = from !== '' && isLateNotice(type, from, options.today, options.policy);
  return (
    <>
      <Note tone="info" icon={CalendarClock}>
        <b>{t('notice.label')}</b> {text}
      </Note>
      <div role="status">
        {late ? (
          <Note tone="warning" icon={AlarmClock}>
            <b>{t('notice.lateTitle')}</b> {t('notice.lateBody')}
          </Note>
        ) : null}
      </div>
    </>
  );
}

/** On My balances: the period of every type that has one. */
export function NoticeCard({ policy }: { policy: NoticePolicy }) {
  const { t } = useTranslation(['leave', 'attendance']);
  const textOf = useNoticeText();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-card-title">{t('notice.title')}</CardTitle>
      </CardHeader>
      <CardBody>
        <dl className="m-0 grid grid-cols-3 gap-4 text-body-sm max-phone:grid-cols-1">
          {TYPES_WITH_NOTICE.map((type) => (
            <div key={type} className="grid gap-0.5">
              <dt className="font-semibold">{t(`attendance:leaveType.${type}`)}</dt>
              <dd className="m-0 text-ink-muted">{textOf(type, policy)}</dd>
            </div>
          ))}
        </dl>
        <p className="m-0 mt-4 text-caption text-ink-muted">{t('notice.companyRule')}</p>
      </CardBody>
    </Card>
  );
}

/** "Late notice", for the approver and on the request itself. */
export function LateNoticeBadge() {
  const { t } = useTranslation('leave');
  return (
    <Badge tone="warning" icon={AlarmClock}>
      {t('notice.badge')}
    </Badge>
  );
}
