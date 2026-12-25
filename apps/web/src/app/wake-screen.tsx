// Covers the window while a sleeping free server starts (lib/wake-up.ts): what is happening, how long it takes, and
// after five minutes a button to try again. A dialog, so screen readers read it out and nothing behind it is reachable.
import { AlertDialog } from 'radix-ui';
import { useTranslation } from 'react-i18next';
import { BrandMark } from '@/components/ui/brand-mark';
import { Button } from '@/components/ui/button';
import { useWakeStore } from '@/lib/wake-up';

function Waking() {
  const { t } = useTranslation('demo');
  return (
    <>
      <AlertDialog.Title className="m-0 text-title-lg">{t('wakingTitle')}</AlertDialog.Title>
      <span className="splash-track" aria-hidden="true">
        <i />
      </span>
      <AlertDialog.Description className="m-0 text-ui text-ink-muted">
        {t('wakingText')}
      </AlertDialog.Description>
    </>
  );
}

function Stuck() {
  const { t } = useTranslation(['demo', 'common']);
  const tryAgain = useWakeStore((store) => store.tryAgain);
  return (
    <>
      <AlertDialog.Title className="m-0 text-title-lg">{t('stuckTitle')}</AlertDialog.Title>
      <AlertDialog.Description className="m-0 text-ui text-ink-muted">
        {t('stuckText')}
      </AlertDialog.Description>
      <Button size="lg" autoFocus onClick={tryAgain}>
        {t('common:retry')}
      </Button>
    </>
  );
}

export function WakeScreen() {
  const state = useWakeStore((store) => store.state);
  return (
    <AlertDialog.Root open={state !== 'awake'}>
      <AlertDialog.Portal>
        {/* Above the splash of index.html, which stays until the first page is there. */}
        <AlertDialog.Content
          onEscapeKeyDown={(event) => {
            event.preventDefault();
          }}
          className="safe-x safe-top fixed inset-0 z-110 overflow-y-auto bg-bg text-ink outline-none"
        >
          <div className="grid min-h-full place-items-center p-6">
            {/* Read out again when it changes from waiting to "try again". */}
            <div role="status" className="grid max-w-110 justify-items-center gap-4 text-center">
              <BrandMark />
              {state === 'stuck' ? <Stuck /> : <Waking />}
            </div>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
