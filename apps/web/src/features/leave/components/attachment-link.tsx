// A request's file name that opens the AttachmentViewer (preview, new tab, download). A name without a stored
// file is shown as plain text. Clicks stay here, so a clickable table row does not open the request as well.
import type { RequestAttachment } from '@hrflow/shared';
import { Paperclip } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/icon';
import { cn } from '@/lib/cn';
import { AttachmentViewer } from './attachment-viewer';

const BASE =
  'inline-flex max-w-full items-center gap-1.5 border-0 bg-transparent p-0 text-start leading-[inherit] text-primary';

/** Enter or Space on the link must not also open a clickable row's request. */
const stopHere = (event: KeyboardEvent) => {
  event.stopPropagation();
};

function FileName({ name }: { name: string }) {
  return (
    <>
      <Icon icon={Paperclip} className="flex-none" />
      <span dir="ltr" className="truncate">
        {name}
      </span>
    </>
  );
}

interface AttachmentLinkProps {
  requestId: string;
  attachment: RequestAttachment;
  /** "caption" under another value in a table cell; "value" as a fact on the details page. */
  size?: 'caption' | 'value';
}

export function AttachmentLink({ requestId, attachment, size = 'value' }: AttachmentLinkProps) {
  const { t } = useTranslation('leave');
  const [open, setOpen] = useState(false);
  const sizeClass = size === 'caption' ? 'text-caption font-normal' : 'text-ui font-semibold';
  const content = <FileName name={attachment.name} />;
  if (!attachment.downloadable) return <span className={cn(BASE, sizeClass)}>{content}</span>;
  return (
    <>
      <button
        type="button"
        aria-label={t('openAttachment', { name: attachment.name })}
        aria-haspopup="dialog"
        onClick={(event) => {
          event.stopPropagation();
          setOpen(true);
        }}
        onKeyDown={stopHere}
        className={cn(
          BASE,
          sizeClass,
          'tap cursor-pointer hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        )}
      >
        {content}
      </button>
      <AttachmentViewer
        requestId={requestId}
        name={attachment.name}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  );
}
