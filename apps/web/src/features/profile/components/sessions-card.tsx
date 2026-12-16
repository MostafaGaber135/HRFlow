// The devices this person is signed in on, and one button that signs the others out.
import type { ActiveSession } from '@hrflow/shared';
import { Monitor, Smartphone } from 'lucide-react';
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
import { errorKey } from '@/lib/known-error';
import { useActiveSessions, useSignOutOthers } from '../api/profile-api';
import { deviceName, isPhone } from '../device-name';

function SessionRow({ session }: { session: ActiveSession }) {
  const { t } = useTranslation('profile');
  const { locale } = useLocale();
  const name = deviceName(session.device);
  const lastUsed = formatShortDateTime(new Date(session.lastUsedAt), locale);
  return (
    <li className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      <Icon icon={isPhone(session.device) ? Smartphone : Monitor} className="text-ink-muted" />
      <div className="grid min-w-0 flex-1">
        <b className="text-label">{name ? isolateLtr(name) : t('unknownDevice')}</b>
        <small className="text-caption font-normal text-ink-muted">
          {isolateNumbers(t('lastUsed', { time: lastUsed }))}
        </small>
      </div>
      {session.current ? <Badge tone="success">{t('thisDevice')}</Badge> : null}
    </li>
  );
}

function SignOutOthers() {
  const { t } = useTranslation(['profile', 'errors']);
  const signOut = useSignOutOthers();
  const run = () => {
    signOut.mutate(undefined, {
      onSuccess: () => notify.success(t('othersSignedOut')),
      onError: (error) => notify.danger(t(`errors:${errorKey(error)}`)),
    });
  };
  return (
    <Button
      variant="outline"
      className="justify-self-start"
      disabled={signOut.isPending}
      onClick={run}
    >
      {t('signOutOthers')}
    </Button>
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
  const { items } = query.data;
  return (
    <>
      <ul className="m-0 list-none divide-y divide-border p-0">
        {items.map((session) => (
          <SessionRow key={session.id} session={session} />
        ))}
      </ul>
      {items.length > 1 ? <SignOutOthers /> : null}
    </>
  );
}

export function SessionsCard() {
  const { t } = useTranslation('profile');
  return (
    <SettingsCard title={t('sessions')}>
      <SessionList />
    </SettingsCard>
  );
}
