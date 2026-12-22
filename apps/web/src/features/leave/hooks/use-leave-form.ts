// State of the new-request form: type, period, reason and file, validated by the shared schema and period rules
// before anything is sent. Refusals from the server land next to the field they are about.
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ATTACHMENT_MAX_BYTES,
  LEAVE_PROBLEMS,
  leaveRequestInputSchema,
  type LeaveFormOptions,
  type LeaveRequestDetail,
  type LeaveRequestInput,
} from '@hrflow/shared';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { notify } from '@/components/ui/toast';
import { SERVER_ERROR_TYPE, fieldMessage } from '@/features/auth/field-message';
import { errorKey, type ErrorCopyKey } from '@/lib/known-error';
import { useErrorText } from '@/lib/use-error-text';
import { useCreateLeave } from '../api/leave-api';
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
  'ATTACHMENT_REQUIRED',
  'PAYLOAD_TOO_LARGE',
];
const ALLOWED_FILE_NAME = /\.(pdf|jpe?g|png)$/i;

function fileProblem(file: File): ErrorCopyKey | undefined {
  if (!ALLOWED_FILE_NAME.test(file.name)) return 'ATTACHMENT_INVALID';
  return file.size > ATTACHMENT_MAX_BYTES ? 'PAYLOAD_TOO_LARGE' : undefined;
}

function useAttachment() {
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<ErrorCopyKey | undefined>();
  const choose = (next: File | null) => {
    const problem = next ? fileProblem(next) : undefined;
    setError(problem);
    setFile(problem ? null : next);
  };
  return { file, error, choose, setError };
}

function useAfterSave(approverName: string) {
  const { t } = useTranslation('leave');
  const navigate = useNavigate();
  return (request: LeaveRequestDetail) => {
    if (request.status === 'draft') {
      notify.success(t('draftToast'));
      void navigate({ to: '/requests' });
      return;
    }
    notify.success(t('submittedToast'), t('submittedDetail', { name: approverName }));
    void navigate({ to: '/requests/$requestId', params: { requestId: request.id } });
  };
}

function useLeaveFields() {
  const { t } = useTranslation('leave');
  const form = useForm({
    resolver: zodResolver(leaveRequestInputSchema),
    defaultValues: EMPTY_FORM,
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

export function useLeaveForm(options: LeaveFormOptions) {
  const { t } = useTranslation(['leave', 'errors']);
  const errorText = useErrorText();
  const { locale } = useLocale();
  const { form, ...fields } = useLeaveFields();
  const attachment = useAttachment();
  const create = useCreateLeave();
  const onSaved = useAfterSave(options.approver?.name[locale] ?? t('companyAdmins'));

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
    const fileMissing =
      input.intent === 'submit' && !attachment.file && documentRule(input.type, options).required;
    if (problem) showProblem(problem);
    else if (fileMissing) showProblem('ATTACHMENT_REQUIRED');
    else create.mutate({ input, file: attachment.file }, { onSuccess: onSaved, onError });
  });
  return {
    ...fields,
    attachment,
    documentRule: documentRule(fields.type, options),
    pending: create.isPending,
    save: (intent: LeaveRequestInput['intent']) => {
      form.setValue('intent', intent);
      void send();
    },
  };
}

export type LeaveFormState = ReturnType<typeof useLeaveForm>;
