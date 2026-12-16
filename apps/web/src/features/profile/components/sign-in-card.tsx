// How the person signs in: address and password, each changed in its own drawer.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { SettingsCard } from '@/features/settings/components/settings-card';
import { Ltr } from '@/lib/bidi';
import { EmailDrawer } from './email-drawer';
import { PasswordDrawer } from './password-drawer';

export function SignInCard({ email }: { email: string }) {
  const { t } = useTranslation(['profile', 'auth']);
  const [open, setOpen] = useState<'email' | 'password' | null>(null);
  const close = () => {
    setOpen(null);
  };
  const rows = [
    { key: 'email', label: t('auth:email'), value: <Ltr>{email}</Ltr>, action: t('changeEmail') },
    { key: 'password', label: t('auth:password'), value: '••••••••', action: t('changePassword') },
  ] as const;
  return (
    <SettingsCard title={t('signIn')}>
      {rows.map(({ key, label, value, action }) => (
        <div key={key} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="grid min-w-0">
            <span className="text-caption font-normal text-ink-muted">{label}</span>
            <span className="text-ui font-medium wrap-anywhere">{value}</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setOpen(key);
            }}
          >
            {action}
          </Button>
        </div>
      ))}
      {open === 'email' ? <EmailDrawer onClose={close} /> : null}
      {open === 'password' ? <PasswordDrawer onClose={close} /> : null}
    </SettingsCard>
  );
}
