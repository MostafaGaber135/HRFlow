// Side card of a request: the reviewer's decision form, or the status in words (a draft with its actions,
// waiting for someone, withdrawn, or who decided and when).
import { MAX_COMMENT_LENGTH, needsDocument, type LeaveRequestDetail } from '@hrflow/shared';
import { Link } from '@tanstack/react-router';
import { Info, Paperclip, Pencil, Send } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Icon } from '@/components/ui/icon';
import { Textarea } from '@/components/ui/input';
import { Note } from '@/components/ui/note';
import { notify } from '@/components/ui/toast';
import { useIsDemo } from '@/features/demo/use-is-demo';
import { useIsSelf } from '@/features/employees/hooks/use-is-self';
import { formatShortDateTime } from '@/lib/format';
import { useErrorText } from '@/lib/use-error-text';
import { useSubmitDraft } from '../api/leave-api';
import { useApproverName, useSentToast } from '../hooks/use-approver';
import { useDecision, type Decision } from '../hooks/use-decision';
import { DecisionButtons } from './decision-buttons';
import { DiscardDraft, WithdrawRequest } from './request-removal';
import { RequestStatusBadge } from './request-status-badge';

const BOLD = { b: <b /> };

interface RequestProps {
  request: LeaveRequestDetail;
}

function WaitingFor({ approver }: Pick<LeaveRequestDetail, 'approver'>) {
  const { t } = useTranslation('leave');
  const name = useApproverName()(approver);
  return (
    <p className="m-0 text-body-sm text-ink-muted">
      <Trans t={t} i18nKey="waitingFor" values={{ name }} components={BOLD} />
    </p>
  );
}

function DecisionComment({ decision }: { decision: Decision }) {
  const { t } = useTranslation('leave');
  return (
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
  );
}

function DecisionForm({ request }: RequestProps) {
  const decision = useDecision(request);
  const isDemo = useIsDemo();
  const isSelf = useIsSelf();
  const manager = request.approver?.kind === 'manager' ? request.approver.person : null;
  return (
    <CardBody className="grid gap-4">
      {manager && !isSelf(manager.id) ? <WaitingFor approver={request.approver} /> : null}
      {isDemo ? null : <DecisionComment decision={decision} />}
      <div className="flex flex-wrap items-center gap-3">
        <DecisionButtons decision={decision} size="md" className="flex-1" />
      </div>
    </CardBody>
  );
}

function SubmitDraft({ request, blocked }: RequestProps & { blocked: boolean }) {
  const { t } = useTranslation('leave');
  const errorText = useErrorText();
  const submit = useSubmitDraft();
  const showSent = useSentToast();
  const onSubmit = () => {
    submit.mutate(request.id, {
      onSuccess: () => {
        showSent(request.approver);
      },
      onError: (error) => {
        notify.danger(errorText(error));
      },
    });
  };
  return (
    <Button disabled={submit.isPending || blocked} onClick={onSubmit}>
      <Icon icon={Send} directional />
      {t('submitNow')}
    </Button>
  );
}

function DraftStatus({ request }: RequestProps) {
  const { t } = useTranslation('leave');
  const missingDocument = needsDocument(request.type) && !request.attachment;
  return (
    <div className="grid gap-3.5">
      <p className="m-0 text-body-sm text-ink-muted">{t('draftNote')}</p>
      {missingDocument ? (
        <Note tone="warning" icon={Paperclip}>
          {t('draftNeedsDocument')}
        </Note>
      ) : null}
      {request.approver?.kind === 'automatic' ? (
        <Note tone="info" icon={Info}>
          {t('autoApprove')}
        </Note>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <SubmitDraft request={request} blocked={missingDocument} />
        <Button asChild variant="outline">
          <Link to="/requests/$requestId/edit" params={{ requestId: request.id }}>
            <Icon icon={Pencil} />
            {t('editDraft')}
          </Link>
        </Button>
        <DiscardDraft request={request} />
      </div>
    </div>
  );
}

function StatusText({ request }: RequestProps) {
  const { t } = useTranslation('leave');
  const { locale } = useLocale();
  const { decision, approver } = request;
  if (request.status === 'cancelled')
    return <p className="m-0 text-body-sm text-ink-muted">{t('withdrawnNote')}</p>;
  if (!decision)
    return (
      <div className="grid justify-items-start gap-3.5">
        <WaitingFor approver={approver} />
        {request.viewer.canWithdraw ? <WithdrawRequest request={request} /> : null}
      </div>
    );
  if (decision.automatic)
    return <p className="m-0 text-body-sm text-ink-muted">{t('autoApproved')}</p>;
  const values = {
    name: decision.by?.name[locale] ?? t('companyAdmins'),
    date: formatShortDateTime(new Date(decision.at), locale),
  };
  return (
    <p className="m-0 text-body-sm text-ink-muted">
      <Trans t={t} i18nKey="decidedBy" values={values} components={BOLD} />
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
