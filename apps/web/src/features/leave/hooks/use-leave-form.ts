// State of the request form, for a new request or a draft being edited: type, period, reason and file, validated by the shared schema and period rules
// before anything is sent. Refusals from the server land next to the field they are about.
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ATTACHMENT_MAX_BYTES,
  LEAVE_PROBLEMS,
  leaveRequestInputSchema,
  needsDocument,
  type LeaveApprover,
  type LeaveFormOptions,
  type LeaveRequestDetail,
  type LeaveRequestInput,
} from '@hrflow/shared';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { notify } from '@/components/ui/toast';
import { SERVER_ERROR_TYPE, fieldMessage } from '@/features/auth/field-message';
import { useIsDemo } from '@/features/demo/use-is-demo';
import { errorKey, type ErrorCopyKey } from '@/lib/known-error';
import { useErrorText } from '@/lib/use-error-text';
import { useSaveLeave, type SavedLeave } from '../api/leave-api';
import { useSentToast } from './use-approver';
import { documentRule, periodProblem, type PickedPeriod } from './leave-period';

const EMPTY_FORM: LeaveRequestInput = {
  type: 'annual',
  from: '',
  to: '',
  reason: '',
  intent: 'submit',
};
/** Every rule about the period or the type lands under the dates. */
const PERIOD_ERRORS: readonly ErrorCopyKey[] = [...LEAVE_PROBLEMS, 'LEAVE_OVERLAP'];
const FILE_ERRORS: readonly ErrorCopyKey[] = [
  'ATTACHMENT_INVALID',
  'ATTACHMENT_MISMATCH',
  'ATTACHMENT_REQUIRED',
  'PAYLOAD_TOO_LARGE',
];
const ALLOWED_FILE_NAME = /\.(pdf|jpe?g|png)$/i;

function fileProblem(file: File): ErrorCopyKey | undefined {
  if (!ALLOWED_FILE_NAME.test(file.name)) return 'ATTACHMENT_INVALID';
  return file.size > ATTACHMENT_MAX_BYTES ? 'PAYLOAD_TOO_LARGE' : undefined;
}

function useAttachment(savedName: string | null) {
  const [file, setFile] = useState<File | null>(null);
  const [saved, setSaved] = useState(savedName);
  const [error, setError] = useState<ErrorCopyKey | undefined>();
  const choose = (next: File | null) => {
    const problem = next ? fileProblem(next) : undefined;
    setError(problem);
    setFile(problem ? null : next);
  };
  const remove = () => {
    choose(null);
    setSaved(null);
  };
  /** The file the request will have: the one just chosen, else the draft's own. */
  return { file, name: file?.name ?? saved, saved, error, choose, remove, setError };
}

function useAfterSave(approver: LeaveApprover) {
  const { t } = useTranslation('leave');
  const navigate = useNavigate();
  const showSent = useSentToast();
  return (request: LeaveRequestDetail) => {
    if (request.status === 'draft') {
      const missing = needsDocument(request.type) && !request.attachment;
      notify.success(t('draftToast'), missing ? t('draftNeedsDocument') : undefined);
      void navigate({ to: '/requests' });
      return;
    }
    showSent(approver);
    void navigate({ to: '/requests/$requestId', params: { requestId: request.id } });
  };
}

function draftValues(draft: LeaveRequestDetail | undefined): LeaveRequestInput {
  if (!draft) return EMPTY_FORM;
  const { type, from, to, reason } = draft;
  return { type, from, to, reason, intent: 'submit' };
}

function useLeaveFields(draft: LeaveRequestDetail | undefined) {
  const { t } = useTranslation(['leave', 'demo']);
  // The public demo has no reason field: strangers would read each other's words. The server writes its own.
  const fixedReason = useIsDemo() ? { reason: t('demo:request') } : {};
  const form = useForm({
    resolver: zodResolver(leaveRequestInputSchema),
    defaultValues: { ...draftValues(draft), ...fixedReason },
  });
  const [type, from, to] = useWatch({ control: form.control, name: ['type', 'from', 'to'] });
  const { errors } = form.formState;
  return {
    form,
    type,
    period: { from, to },
    reasonField: form.register('reason'),
    datesError: fieldMessage(errors.from ?? errors.to, t('datesRequired')),
    reasonError: fieldMessage(errors.reason, t('reasonRequired')),
    setType: (next: LeaveRequestInput['type']) => {
      form.setValue('type', next);
      form.clearErrors();
    },
    setPeriod: (next: PickedPeriod) => {
      form.setValue('from', next.from);
      form.setValue('to', next.to);
      form.clearErrors();
    },
  };
}

/** For a draft being edited: which one, and whether its own file stays. */
const editing = (
  draft: LeaveRequestDetail | undefined,
  savedFile: string | null,
): Pick<SavedLeave, 'draft'> =>
  draft ? { draft: { id: draft.id, savedFile: savedFile ? 'keep' : 'remove' } } : {};

export function useLeaveForm(options: LeaveFormOptions, draft?: LeaveRequestDetail) {
  const { t } = useTranslation(['leave', 'errors']);
  const errorText = useErrorText();
  const { form, ...fields } = useLeaveFields(draft);
  const attachment = useAttachment(draft?.attachment?.name ?? null);
  const saving = useSaveLeave();
  const onSaved = useAfterSave(options.approver);

  const showProblem = (key: ErrorCopyKey) => {
    if (PERIOD_ERRORS.includes(key))
      form.setError('from', { type: SERVER_ERROR_TYPE, message: t(`errors:${key}`) });
    else if (FILE_ERRORS.includes(key)) attachment.setError(key);
    else notify.danger(t(`errors:${key}`));
  };
  const onError = (error: Error) => {
    const key = errorKey(error);
    if (PERIOD_ERRORS.includes(key) || FILE_ERRORS.includes(key)) showProblem(key);
    else notify.danger(errorText(error));
  };
  const send = form.handleSubmit((input) => {
    const problem = periodProblem(input.type, input, options);
    // A draft may wait for its document, but only the document allows sick leave that has already begun.
    const fileMissing =
      (input.intent === 'submit' || input.from < options.today) &&
      !attachment.name &&
      needsDocument(input.type);
    if (problem) showProblem(problem);
    else if (fileMissing) showProblem('ATTACHMENT_REQUIRED');
    else
      saving.mutate(
        { input, file: attachment.file, ...editing(draft, attachment.saved) },
        { onSuccess: onSaved, onError },
      );
  });
  return {
    ...fields,
    attachment,
    documentRule: documentRule(fields.type, options),
    pending: saving.isPending,
    save: (intent: LeaveRequestInput['intent']) => {
      form.setValue('intent', intent);
      void send();
    },
  };
}

export type LeaveFormState = ReturnType<typeof useLeaveForm>;
