// Replica of docs/design/components/Modal/preview.html: the check-out confirmation, open inside a framed area.
import { LogOut } from 'lucide-react';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import type { SampleCopy } from '../../sample-copy';
import { PreviewColumns } from '../preview-frame';

function FramedDialog({ copy }: { copy: SampleCopy }) {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  return (
    <div
      ref={setFrame}
      className="relative h-62.5 overflow-hidden rounded-lg border border-border bg-bg"
    >
      {frame ? (
        <ConfirmDialog
          open
          onOpenChange={() => undefined}
          container={frame}
          contained
          preventAutoFocus
          icon={LogOut}
          iconDirectional
          title={copy.checkoutTitle}
          description={copy.checkoutBody}
          cancelLabel={copy.cancel}
          confirmLabel={copy.confirmCheckout}
          confirmVariant="destructive"
          onConfirm={() => undefined}
        />
      ) : null}
    </div>
  );
}

export function ModalPreview() {
  return <PreviewColumns>{(_locale, copy) => <FramedDialog copy={copy} />}</PreviewColumns>;
}
