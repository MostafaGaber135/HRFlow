// Asks before leaving a page with unsaved edits: links, the browser's Back and Forward, and (in the browser's own
// words) closing or reloading the tab. Mounted once, in the signed-in layout.
import { useBlocker } from '@tanstack/react-router';
import { TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useUnsavedStore } from './use-unsaved-changes';

export function UnsavedChangesGuard() {
  const { t } = useTranslation('common');
  const unsaved = useUnsavedStore((state) => state.forms.size > 0);
  const blocker = useBlocker({
    // Read at the moment of leaving: a form that was just saved must not ask.
    shouldBlockFn: ({ current, next }) =>
      useUnsavedStore.getState().forms.size > 0 && current.pathname !== next.pathname,
    enableBeforeUnload: () => useUnsavedStore.getState().forms.size > 0,
    disabled: !unsaved,
    withResolver: true,
  });
  return (
    <ConfirmDialog
      open={blocker.status === 'blocked'}
      onOpenChange={(open) => {
        if (!open) blocker.reset?.();
      }}
      icon={TriangleAlert}
      title={t('unsaved.title')}
      description={t('unsaved.body')}
      cancelLabel={t('unsaved.stay')}
      confirmLabel={t('unsaved.leave')}
      confirmVariant="destructive"
      onConfirm={() => {
        blocker.proceed?.();
      }}
    />
  );
}
