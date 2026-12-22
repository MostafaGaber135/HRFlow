// Which notifications reach this person in the app and by e-mail. A topic is offered to people who can receive it.
import {
  NOTIFICATION_TOPICS,
  type NotificationPreferences,
  type NotificationTopic,
  type PermissionKey,
} from '@hrflow/shared';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Switch } from '@/components/ui/checkbox';
import { notify } from '@/components/ui/toast';
import { canAny } from '@/features/authorization/can';
import { useSignedInUser } from '@/features/shell/hooks/use-signed-in-user';
import { useErrorText } from '@/lib/use-error-text';
import { useSavePreferences } from '../api/profile-api';

const TOPIC_PERMISSIONS: Record<NotificationTopic, readonly PermissionKey[]> = {
  leaveSubmitted: ['lv.team', 'lv.all'],
  leaveDecision: ['lv.req'],
  monthlyReport: ['rp.view'],
  attendanceReminder: ['att.self'],
};
const CHANNELS = ['inApp', 'email'] as const;
type Channel = (typeof CHANNELS)[number];
const CHANNEL_LABELS = { inApp: 'inApp', email: 'byEmail' } as const;

interface TopicRowProps {
  topic: NotificationTopic;
  channels: Record<Channel, boolean>;
  disabled: boolean;
  onChange: (channel: Channel, on: boolean) => void;
}

function TopicRow({ topic, channels, disabled, onChange }: TopicRowProps) {
  const { t } = useTranslation('profile');
  const name = t(`topics.${topic}`);
  return (
    <tr className="border-t border-border">
      <th scope="row" className="py-3 text-start font-normal">
        {name}
      </th>
      {CHANNELS.map((channel) => (
        <td key={channel} className="py-3 text-center">
          <Switch
            className="align-middle"
            aria-label={`${name} · ${t(CHANNEL_LABELS[channel])}`}
            checked={channels[channel]}
            disabled={disabled}
            onCheckedChange={(on) => {
              onChange(channel, on);
            }}
          />
        </td>
      ))}
    </tr>
  );
}

/** Shows a choice at once, and returns to the stored one if it could not be saved. */
function useNotificationChoices(saved: NotificationPreferences) {
  const { t } = useTranslation(['profile', 'errors']);
  const errorText = useErrorText();
  const save = useSavePreferences();
  const shown = (save.isPending ? save.variables.notifications : undefined) ?? saved;
  const change = (topic: NotificationTopic, channel: Channel, on: boolean) => {
    const notifications = { ...shown, [topic]: { ...shown[topic], [channel]: on } };
    save.mutate(
      { notifications },
      {
        onSuccess: () => notify.success(t('choiceSaved')),
        onError: (error) => notify.danger(errorText(error)),
      },
    );
  };
  return { shown, change, saving: save.isPending };
}

/** E-mailed notices link here ("Manage e-mail notifications": /profile#notifications). */
const SECTION_ID = 'notifications';

/** The page loads after the browser looked for the anchor, so the table brings itself into view. */
function useLinkedFromMail() {
  const ref = useRef<HTMLTableElement>(null);
  useEffect(() => {
    if (window.location.hash === `#${SECTION_ID}`) ref.current?.scrollIntoView({ block: 'start' });
  }, []);
  return ref;
}

export function NotificationTable({ saved }: { saved: NotificationPreferences }) {
  const { t } = useTranslation('profile');
  const { user } = useSignedInUser();
  const { shown, change, saving } = useNotificationChoices(saved);
  const topics = NOTIFICATION_TOPICS.filter((topic) =>
    canAny(user.permissions, TOPIC_PERMISSIONS[topic]),
  );
  const table = useLinkedFromMail();
  return (
    <table ref={table} id={SECTION_ID} className="w-full scroll-mt-6 border-collapse text-ui">
      <thead>
        <tr className="text-caption text-ink-muted">
          <th className="py-2 text-start font-semibold">{t('notifications')}</th>
          {CHANNELS.map((channel) => (
            <th key={channel} className="w-18 py-2 text-center font-semibold">
              {t(CHANNEL_LABELS[channel])}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {topics.map((topic) => (
          <TopicRow
            key={topic}
            topic={topic}
            channels={shown[topic]}
            disabled={saving}
            onChange={(channel, on) => {
              change(topic, channel, on);
            }}
          />
        ))}
      </tbody>
    </table>
  );
}
