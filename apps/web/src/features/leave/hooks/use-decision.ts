// Approve or reject with its toasts. Rejecting needs a comment: the error appears under the field and nothing
// is sent. It goes away when the person types, decides again, or turns to another row (`lastActed` is shared by the
// rows of a table). `request` is any row or detail that names the person and the request code.
import type { LeavePerson } from '@hrflow/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { notify } from '@/components/ui/toast';
import { useIsDemo } from '@/features/demo/use-is-demo';
import { useErrorText } from '@/lib/use-error-text';
import { useDecideLeave, type LeaveDecision } from '../api/leave-api';

interface DecidableRequest {
  id: string;
  code: string;
  employee: LeavePerson;
}

/** The request acted on last, shared by the rows of a table so that only that row shows an error. */
export interface LastActed {
  id: string | undefined;
  set: (id: string) => void;
}

/** The public demo takes no words from visitors, and a rejection still needs some; the server writes its own. */
function useCommentText() {
  const { t } = useTranslation('demo');
  const isDemo = useIsDemo();
  const [typed, setComment] = useState('');
  return { comment: isDemo ? t('request') : typed, setComment };
}

export function useDecision(request: DecidableRequest, lastActed?: LastActed) {
  const { t } = useTranslation(['leave', 'errors']);
  const errorText = useErrorText();
  const { locale } = useLocale();
  const decide = useDecideLeave();
  const { comment, setComment } = useCommentText();
  const [error, setError] = useState<string | undefined>();

  const send = (outcome: LeaveDecision['outcome']) => {
    lastActed?.set(request.id);
    setError(undefined);
    if (outcome === 'reject' && !comment.trim()) {
      setError(t('rejectReasonRequired'));
      return;
    }
    const onSuccess = () => {
      const detail = `${request.employee.name[locale]} · ${request.code}`;
      if (outcome === 'approve') notify.success(t('approvedToast'), detail);
      else notify.warning(t('rejectedToast'), detail);
    };
    const onError = (failure: Error) => {
      notify.danger(errorText(failure));
    };
    decide.mutate({ id: request.id, outcome, comment }, { onSuccess, onError });
  };
  return {
    comment,
    error: lastActed && lastActed.id !== request.id ? undefined : error,
    pending: decide.isPending,
    setComment: (next: string) => {
      setComment(next);
      setError(undefined);
    },
    approve: () => {
      send('approve');
    },
    reject: () => {
      send('reject');
    },
  };
}

export type Decision = ReturnType<typeof useDecision>;
