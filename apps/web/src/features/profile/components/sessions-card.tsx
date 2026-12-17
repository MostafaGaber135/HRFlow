// The devices this person is signed in on: browser and system, first sign-in and last use, a Sign out button on
// every other device and one for all of them. Each sign-out needs the password and a code from the account's mailbox.
import type { ActiveSession, Device } from '@hrflow/shared';
import { LogOut, Monitor, Smartphone } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { LoadError } from '@/components/hr/load-error';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { notify } from '@/components/ui/toast';
import { SettingsCard } from '@/features/settings/components/settings-card';
import { isolateLtr, isolateNumbers } from '@/lib/bidi';
import { formatShortDateTime } from '@/lib/format';
import { useActiveSessions, useSignOutDevice, useSignOutOthers } from '../api/profile-api';
import { StepUpDrawer } from './step-up-drawer';

/** "Chrome on Windows", "Safari", or "Unknown device" when the browser said nothing we know. */
export function useDeviceName() {
  const { t } = useTranslation('profile');
  return ({ browser, system }: Device): string => {
    if (browser && system) return t('deviceOn', { browser, system });
    return browser ?? system ?? t('unknownDevice');
  };
}

interface SessionRowProps {
  session: ActiveSession;
  onSignOut: (session: ActiveSession) => void;
}

function SessionRow({ session, onSignOut }: SessionRowProps) {
  const { t } = useTranslation('profile');
  const { locale } = useLocale();
  const name = useDeviceName()(session.device);
  const when = (moment: string) => formatShortDateTime(new Date(moment), locale);
  return (
    <li className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      <Icon icon={session.device.phone ? Smartphone : Monitor} className="text-ink-muted" />
      <div className="grid min-w-0 flex-1">
        <b className="truncate text-label">{isolateLtr(name)}</b>
        <small className="text-caption font-normal text-ink-muted">
          {isolateNumbers(t('firstSignIn', { time: when(session.startedAt) }))}
          {' · '}
          {isolateNumbers(t('lastUsed', { time: when(session.lastUsedAt) }))}
        </small>
      </div>
      {session.current ? (
        <Badge tone="success">{t('thisDevice')}</Badge>
      ) : (
        <Button
          variant="ghost"
          size="sm"
          aria-label={t('signOutDeviceNamed', { device: name })}
          onClick={() => {
            onSignOut(session);
          }}
        >
          <LogOut aria-hidden="true" className="rtl:-scale-x-100" />
          {t('signOutDevice')}
        </Button>
      )}
    </li>
  );
}

type Pending = { kind: 'others' } | { kind: 'device'; session: ActiveSession } | null;

function SignOutDrawers({ pending, onClose }: { pending: Pending; onClose: () => void }) {
  const { t } = useTranslation('profile');
  const signOutOthers = useSignOutOthers();
  const signOutDevice = useSignOutDevice();
  const deviceName = useDeviceName();
  if (!pending) return null;
  if (pending.kind === 'others')
    return (
      <StepUpDrawer
        action="sign_out_others"
        title={t('stepUpTitle.sign_out_others')}
        onClose={onClose}
        perform={async (proof) => {
          await signOutOthers(proof);
          notify.success(t('othersSignedOut'));
          onClose();
        }}
      />
    );
  const { session } = pending;
  return (
    <StepUpDrawer
      action="sign_out_device"
      title={t('stepUpTitle.sign_out_device', { device: deviceName(session.device) })}
      onClose={onClose}
      perform={async (proof) => {
        await signOutDevice(session.id, proof);
        notify.success(t('deviceSignedOut'));
        onClose();
      }}
    />
  );
}

function SessionItems({ items }: { items: readonly ActiveSession[] }) {
  const { t } = useTranslation('profile');
  const [pending, setPending] = useState<Pending>(null);
  return (
    <>
      <ul className="m-0 list-none divide-y divide-border p-0">
        {items.map((session) => (
          <SessionRow
            key={session.id}
            session={session}
            onSignOut={(chosen) => {
              setPending({ kind: 'device', session: chosen });
            }}
          />
        ))}
      </ul>
      {items.length > 1 ? (
        <Button
          variant="outline"
          className="justify-self-start"
          onClick={() => {
            setPending({ kind: 'others' });
          }}
        >
          {t('signOutOthers')}
        </Button>
      ) : null}
      <SignOutDrawers
        pending={pending}
        onClose={() => {
          setPending(null);
        }}
      />
    </>
  );
}

function SessionList() {
  const { t } = useTranslation('profile');
  const query = useActiveSessions();
  if (query.isError)
    return (
      <LoadError
        title={t('errorTitle')}
        body={t('errorBody')}
        retryLabel={t('retry')}
        onRetry={() => void query.refetch()}
      />
    );
  if (!query.data) return <Skeleton className="h-12" />;
  return <SessionItems items={query.data.items} />;
}

export function SessionsCard() {
  const { t } = useTranslation('profile');
  return (
    <SettingsCard title={t('sessions')}>
      <SessionList />
    </SettingsCard>
  );
}
