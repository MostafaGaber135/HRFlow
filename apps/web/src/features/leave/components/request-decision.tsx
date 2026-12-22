// Side card of a request: the reviewer's decision form, or the status in words (draft with "Submit now",
// waiting for someone, or who decided and when).
import { MAX_COMMENT_LENGTH, type LeaveRequestDetail } from '@hrflow/shared';
import { Send } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Textarea } from '@/components/ui/input';
import { notify } from '@/components/ui/toast';
import { formatShortDateTime } from '@/lib/format';
import { useErrorText } from '@/lib/use-error-text';
import { useSubmitDraft } from '../api/leave-api';
import { useDecision } from '../hooks/use-decision';
import { DecisionButtons } from './decision-buttons';
import { RequestStatusBadge } from './request-status-badge';

const BOLD = { b: <b /> };

interface RequestProps {
  request: LeaveRequestDetail;
}

function DecisionForm({ request }: RequestProps) {
  const { t } = useTranslation('leave');
  const decision = useDecision(request);
  return (
    <CardBody className="grid gap-4">
      <Field label={t('columnComment')} error={decision.error}>
        {(control) => (
          <Textarea
            {...control}
            value={decision.comment}
            maxLength={MAX_COMMENT_LENGTH}
            placeholder={t('addComment')}
            onChange={(event) => {
              decision.setComment(event.target.value);
            }}
          />
        )}
      </Field>
      <div className="flex items-center gap-3">
        <DecisionButtons decision={decision} size="md" className="flex-1" />
      </div>
    </CardBody>
  );
}

function DraftStatus({ request }: RequestProps) {
  const { t } = useTranslation(['leave', 'errors']);
  const errorText = useErrorText();
  const { locale } = useLocale();
  const submit = useSubmitDraft();
  const reviewer = request.lineManager?.name[locale] ?? t('companyAdmins');
  const onSubmit = () => {
    submit.mutate(request.id, {
      onSuccess: () => {
        notify.success(t('submittedToast'), t('submittedDetail', { name: reviewer }));
      },
      onError: (error) => {
        notify.danger(errorText(error));
      },
    });
  };
  return (
    <>
      <p className="m-0 mb-3.5 text-body-sm text-ink-muted">{t('draftNote')}</p>
      <Button disabled={submit.isPending} onClick={onSubmit}>
        <Icon icon={Send} directional />
        {t('submitNow')}
      </Button>
    </>
  );
}

function StatusText({ request }: RequestProps) {
  const { t } = useTranslation('leave');
  const { locale } = useLocale();
  const { decision, lineManager } = request;
  const admins = t('companyAdmins');
  const values = decision
    ? {
        name: decision.by?.name[locale] ?? admins,
        date: formatShortDateTime(new Date(decision.at), locale),
      }
    : { name: lineManager?.name[locale] ?? admins };
  return (
    <p className="m-0 text-body-sm text-ink-muted">
      <Trans
        t={t}
        i18nKey={decision ? 'decidedBy' : 'waitingFor'}
        values={values}
        components={BOLD}
      />
    </p>
  );
}

export function RequestDecision({ request }: RequestProps) {
  const { t } = useTranslation('leave');
  const { canDecide, canSubmit } = request.viewer;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-card-title">
          {t(canDecide ? 'yourDecision' : 'statusTitle')}
        </CardTitle>
        <RequestStatusBadge status={request.status} />
      </CardHeader>
      {canDecide ? (
        <DecisionForm request={request} />
      ) : (
        <CardBody>
          {canSubmit ? <DraftStatus request={request} /> : <StatusText request={request} />}
        </CardBody>
      )}
    </Card>
  );
}
