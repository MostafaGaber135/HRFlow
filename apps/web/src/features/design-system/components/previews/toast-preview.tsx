// Replica of docs/design/components/Toast/preview.html: success, warning, error and info toast cards.
import { ToastCard } from '@/components/ui/toast';
import { PreviewColumns, PreviewStack } from '../preview-frame';

export function ToastPreview() {
  return (
    <PreviewColumns>
      {(_locale, copy) => (
        <PreviewStack>
          {copy.toasts.map((toast) => (
            <ToastCard
              key={toast.tone}
              tone={toast.tone}
              title={toast.title}
              description={toast.description}
              closeLabel={copy.close}
              onClose={() => undefined}
            />
          ))}
        </PreviewStack>
      )}
    </PreviewColumns>
  );
}
