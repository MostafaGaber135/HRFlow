// Attachment drop zone: click, keyboard or drag a PDF, JPG or PNG up to 5 MB. The server checks the real file
// content again; the check here only saves a wasted upload.
import type { LeaveTypeKey } from '@hrflow/shared';
import { Paperclip, Upload } from 'lucide-react';
import { useId, type DragEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/icon';
import { RequiredMark } from '@/components/ui/required-legend';
import type { LeaveFormState } from '../hooks/use-leave-form';

const ACCEPT = '.pdf,.jpg,.jpeg,.png';
/** What each type that needs a document asks for (leave-catalogue.ts). */
const DOCUMENT_HINT: Record<
  LeaveTypeKey,
  'document.sick' | 'document.maternity' | 'document.exam' | null
> = {
  annual: null,
  casual: null,
  sick: 'document.sick',
  maternity: 'document.maternity',
  childbirth: null,
  exam: 'document.exam',
  hajj: null,
  unpaid: null,
};
const ZONE_CLASS =
  'grid cursor-pointer justify-items-center gap-1 rounded-lg border-[1.5px] border-dashed border-border-strong p-5 text-center text-[0.8125rem] leading-[inherit] text-ink-muted hover:bg-muted has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring';

interface AttachmentFieldProps {
  type: LeaveTypeKey;
  attachment: LeaveFormState['attachment'];
  rule: LeaveFormState['documentRule'];
}

function UploadPrompt() {
  const { t } = useTranslation('leave');
  return (
    <>
      <Icon icon={Upload} />
      <span>
        <b className="text-primary">{t('uploadAction')}</b> {t('uploadOrDrag')}
      </span>
      <small className="text-[0.75rem]">{t('uploadTypes')}</small>
    </>
  );
}

function ChosenFile({ name, onRemove }: { name: string; onRemove: () => void }) {
  const { t } = useTranslation('leave');
  return (
    <span className="inline-flex items-center gap-2 text-ink">
      <Icon icon={Paperclip} />
      <b dir="auto" className="break-all text-primary">
        {name}
      </b>
      <button
        type="button"
        onClick={onRemove}
        className="tap flex-none cursor-pointer border-0 bg-transparent p-0 text-[0.8125rem] font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        {t('removeFile')}
      </button>
    </span>
  );
}

interface DropZoneProps extends Pick<AttachmentFieldProps, 'attachment'> {
  id: string;
  required: boolean;
}

function DropZone({ id, attachment, required }: DropZoneProps) {
  const { name, choose, remove, error } = attachment;
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    choose(event.dataTransfer.files[0] ?? null);
  };
  const allowDrop = (event: DragEvent) => {
    event.preventDefault();
  };
  return (
    <label className={ZONE_CLASS} onDragOver={allowDrop} onDrop={onDrop}>
      <input
        id={id}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        aria-required={required ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(event) => {
          choose(event.target.files?.[0] ?? null);
          event.target.value = '';
        }}
      />
      {name ? <ChosenFile name={name} onRemove={remove} /> : <UploadPrompt />}
    </label>
  );
}

export function AttachmentField({ type, attachment, rule }: AttachmentFieldProps) {
  const { t } = useTranslation(['leave', 'errors']);
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <span className="flex">
        <label htmlFor={id} className="text-label">
          {t(rule.required ? 'attachmentRequired' : 'attachmentOptional')}
        </label>
        {rule.required ? <RequiredMark /> : null}
      </span>
      <DropZone id={id} attachment={attachment} required={rule.required} />
      {attachment.error ? (
        <span id={`${id}-error`} role="alert" className="text-caption text-danger">
          {t(`errors:${attachment.error}`)}
        </span>
      ) : rule.required && DOCUMENT_HINT[type] ? (
        <span className="text-caption font-normal text-ink-muted">
          {t(DOCUMENT_HINT[type])} {attachment.name ? null : t('draftMayWait')}
        </span>
      ) : null}
    </div>
  );
}
