// Language, theme and notifications. Every choice counts at once, so there is no Save button here. The language
// follows the person (e-mails too); the theme stays on this device.
import type { Profile } from '@hrflow/shared';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useTheme, type Theme } from '@/app/providers/theme-provider';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { LanguageSwitch } from '@/features/preferences/components/language-switch';
import { SettingsCard } from '@/features/settings/components/settings-card';
import { NotificationTable } from './notification-table';

function Row({ label, help, children }: { label: string; help: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="grid">
        <b className="text-label">{label}</b>
        <small className="text-caption font-normal text-ink-muted">{help}</small>
      </div>
      {children}
    </div>
  );
}

export function PreferencesCard({ profile }: { profile: Profile }) {
  const { t } = useTranslation('profile');
  const { theme, setTheme } = useTheme();
  const themes = [
    { value: 'light', label: t('themeLight') },
    { value: 'dark', label: t('themeDark') },
  ] as const;
  return (
    <SettingsCard title={t('preferences')}>
      <Row label={t('language')} help={t('languageHelp')}>
        <LanguageSwitch />
      </Row>
      <Row label={t('theme')} help={t('themeHelp')}>
        <SegmentedControl<Theme>
          label={t('theme')}
          value={theme}
          options={themes}
          onValueChange={setTheme}
        />
      </Row>
      <NotificationTable saved={profile.notifications} />
    </SettingsCard>
  );
}
