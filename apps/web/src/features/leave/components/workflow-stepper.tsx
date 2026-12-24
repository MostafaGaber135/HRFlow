// Workflow of one request in three steps: draft, submitted, then the decision (waiting, approved, rejected or withdrawn).
import type { LeaveRequestDetail } from '@hrflow/shared';
import { Check, Clock, Undo2, X, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { Icon } from '@/components/ui/icon';
import { cn } from '@/lib/cn';
import { formatShortDateTime } from '@/lib/format';
import { useApproverName } from '../hooks/use-approver';

const DOT_CLASS = {
  done: 'border-primary bg-primary text-primary-fg',
  approved: 'border-success bg-success text-success-fg',
  rejected: 'border-danger bg-danger text-danger-fg',
  current: 'border-warning bg-surface text-warning shadow-[0_0_0_4px_var(--warning-soft)]',
  cancelled: 'border-border-strong bg-muted text-ink-muted',
  todo: 'border-border-strong bg-surface text-ink-muted',
} as const;
/** The line from the previous step's dot; grey only before a step that has not been reached. */
const LINE_CLASS =
  'before:absolute before:top-[17px] before:start-[calc(-50%+22px)] before:end-[calc(50%+22px)] before:h-0.5 before:bg-primary before:content-[""]';

interface Step {
  title: string;
  note: string;
  state: keyof typeof DOT_CLASS;
  icon: LucideIcon;
}

function useSteps(request: LeaveRequestDetail): Step[] {
  const { t } = useTranslation('leave');
  const { locale } = useLocale();
  const at = (instant: string) => formatShortDateTime(new Date(instant), locale);
  const { status, submittedAt, decision, approver } = request;
  const withdrawnAt = request.history.find(({ event }) => event === 'withdrawn')?.at;
  const decidedAt = decision ? at(decision.at) : '';
  const reviewer = useApproverName()(approver);
  const last: Record<typeof status, Step> = {
    draft: { title: t('stepAwaiting'), note: '', state: 'todo', icon: Clock },
    pending: {
      title: t('stepAwaiting'),
      note: t('withReviewer', { name: reviewer }),
      state: 'current',
      icon: Clock,
    },
    approved: { title: t('stepApproved'), note: decidedAt, state: 'approved', icon: Check },
    rejected: { title: t('stepRejected'), note: decidedAt, state: 'rejected', icon: X },
    cancelled: {
      title: t('stepCancelled'),
      note: withdrawnAt ? at(withdrawnAt) : '',
      state: 'cancelled',
      icon: Undo2,
    },
  };
  return [
    { title: t('stepDraft'), note: at(request.createdAt), state: 'done', icon: Check },
    submittedAt
      ? { title: t('stepSubmitted'), note: at(submittedAt), state: 'done', icon: Check }
      : { title: t('stepSubmitted'), note: t('readyToSubmit'), state: 'current', icon: Clock },
    last[status],
  ];
}

export function WorkflowStepper({ request }: { request: LeaveRequestDetail }) {
  return (
    <ol className="m-0 flex list-none items-start p-0">
      {useSteps(request).map((step, index) => (
        <li
          key={index}
          aria-current={step.state === 'current' ? 'step' : undefined}
          className={cn(
            'relative grid flex-1 justify-items-center gap-1 text-center text-[0.8125rem] leading-[inherit]',
            index > 0 && LINE_CLASS,
            step.state === 'todo' && 'before:bg-border-strong',
          )}
        >
          <span
            className={cn(
              'relative z-1 grid size-9 place-items-center rounded-full border-2',
              DOT_CLASS[step.state],
            )}
          >
            <Icon icon={step.icon} />
          </span>
          <b>{step.title}</b>
          <small className="min-h-4 text-[0.75rem] leading-4 text-ink-muted">{step.note}</small>
        </li>
      ))}
    </ol>
  );
}
