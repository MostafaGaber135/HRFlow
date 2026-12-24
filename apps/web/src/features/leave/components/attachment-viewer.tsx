// Shows a leave request's file in a large dialog: a PDF page by page (its viewer loads only then), a picture as itself, with
// "Open in a new tab" and "Download". Files are fetched with the session; nothing is reachable by a public link.
import { Download, ExternalLink, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { lazy, Suspense, type SyntheticEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { IconButton } from '@/components/ui/icon-button';
import { useReturnFocus } from '@/components/ui/return-focus';
import { Skeleton } from '@/components/ui/skeleton';
import { saveAttachment, useAttachmentFile } from '../api/attachment-file';

const PdfPages = lazy(() => import('./pdf-pages'));

interface AttachmentViewerProps {
  requestId: string;
  name: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function FileLoading() {
  const { t } = useTranslation('leave');
  return (
    <div role="status" className="size-full">
      <span className="sr-only">{t('attachmentLoading')}</span>
      <Skeleton className="size-full" />
    </div>
  );
}

function Preview({ url, blob, name }: { url: string; blob: Blob; name: string }) {
  if (blob.type.startsWith('image/'))
    return <img src={url} alt={name} className="mx-auto max-h-full max-w-full object-contain" />;
  return (
    <Suspense fallback={<FileLoading />}>
      <PdfPages blob={blob} name={name} />
    </Suspense>
  );
}

type File = ReturnType<typeof useAttachmentFile>;

function ViewerBody({ file, name }: { file: File; name: string }) {
  const { t } = useTranslation(['leave', 'common']);
  if (file.failed)
    return (
      <div
        role="alert"
        className="grid h-full place-content-center gap-3 text-center text-ink-muted"
      >
        {t('attachmentFailed')}
        <Button variant="outline" onClick={file.retry}>
          {t('common:retry')}
        </Button>
      </div>
    );
  if (!file.blob || !file.url) return <FileLoading />;
  return <Preview url={file.url} blob={file.blob} name={name} />;
}

function ViewerActions({ file, name }: { file: File; name: string }) {
  const { t } = useTranslation('leave');
  const { blob, url } = file;
  return (
    <>
      <Button
        variant="outline"
        disabled={!url}
        onClick={() => {
          if (url) window.open(url, '_blank', 'noopener');
        }}
      >
        <Icon icon={ExternalLink} />
        {t('openInNewTab')}
      </Button>
      <Button
        disabled={!blob}
        onClick={() => {
          if (blob) saveAttachment(blob, name);
        }}
      >
        <Icon icon={Download} />
        {t('download')}
      </Button>
    </>
  );
}

/** Mounted only while the dialog is open, so the file is fetched on opening and dropped on closing. */
function ViewerContent({ requestId, name }: { requestId: string; name: string }) {
  const { t } = useTranslation('common');
  const file = useAttachmentFile(requestId);
  return (
    <>
      <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 squat:py-1">
        <Dialog.Title dir="auto" className="m-0 truncate text-title-md">
          {name}
        </Dialog.Title>
        <Dialog.Close asChild>
          <IconButton label={t('close')}>
            <Icon icon={X} />
          </IconButton>
        </Dialog.Close>
      </div>
      <div className="min-h-0 flex-1 bg-muted p-3">
        <ViewerBody file={file} name={name} />
      </div>
      <div className="flex flex-wrap justify-end gap-2 rounded-b-xl border-t border-border px-5 py-3.5 squat:py-1.5">
        <ViewerActions file={file} name={name} />
      </div>
    </>
  );
}

/** React passes events from a portal up to its React parents: a clickable table row must not hear them. */
const keepInside = {
  onClick: (event: SyntheticEvent) => {
    event.stopPropagation();
  },
};

export function AttachmentViewer(props: AttachmentViewerProps) {
  const returnFocus = useReturnFocus();
  return (
    <Dialog.Root open={props.open} onOpenChange={props.onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay {...keepInside} className="fixed inset-0 z-55 bg-overlay" />
        <Dialog.Content
          {...keepInside}
          {...returnFocus}
          onKeyDown={(event) => {
            event.stopPropagation();
          }}
          aria-describedby={undefined}
          className="fixed inset-4 z-60 m-auto flex h-[min(860px,calc(100dvh-2rem))] w-[min(960px,calc(100vw-2rem))] flex-col rounded-xl border border-border bg-surface text-ink shadow-lg"
        >
          <ViewerContent requestId={props.requestId} name={props.name} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
