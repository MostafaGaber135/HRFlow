// Audit history of a request as a timeline, newest first: who did what, and when.
import type { LeaveRequestDetail } from '@hrflow/shared';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { formatShortDateTime } from '@/lib/format';

/** Arabic names the action ("سارة علي: الموافقة على الطلب"), because a verb would have to guess a gender. */
const SEPARATOR = { ar: ': ', en: ' ' } as const;

const ITEM_CLASS =
  'relative flex gap-3 pb-4 text-body-sm last:pb-0 not-last:before:absolute not-last:before:start-[5px] not-last:before:top-3.5 not-last:before:bottom-0 not-last:before:w-0.5 not-last:before:bg-border not-last:before:content-[""]';

export function AuditHistory({ history }: Pick<LeaveRequestDetail, 'history'>) {
  const { t } = useTranslation('leave');
  const { locale } = useLocale();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-card-title">{t('auditHistory')}</CardTitle>
      </CardHeader>
      <CardBody>
        <ol className="m-0 grid list-none p-0">
          {history.map((entry) => (
            <li key={entry.id} className={ITEM_CLASS}>
              <span
                aria-hidden="true"
                className="relative z-1 mt-1.25 size-3 flex-none rounded-full bg-primary"
              />
              <div>
                {entry.actor ? <b>{entry.actor.name[locale]}</b> : null}
                {SEPARATOR[locale]}
                <span>{t(`event.${entry.event}`)}</span>
                <small className="block text-[0.75rem] text-ink-muted">
                  {formatShortDateTime(new Date(entry.at), locale)}
                </small>
              </div>
            </li>
          ))}
        </ol>
      </CardBody>
    </Card>
  );
}
