// The notifications panel (screens 20 and 21): newest first, unread ones tinted with a dot. Opening one marks it
// as read and goes to its leave request or report. Closes on Escape or a click outside.
import type { NotificationItem, NotificationTone } from '@hrflow/shared';
import { useNavigate } from '@tanstack/react-router';
import { Bell, Check, Clock, Info, X, type LucideIcon } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { EmptyState } from '@/components/hr/empty-state';
import { LoadError } from '@/components/hr/load-error';
import { Icon } from '@/components/ui/icon';
import { LinkButton } from '@/components/ui/link-button';
import { Popover } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { notify } from '@/components/ui/toast';
import { useIsDemo } from '@/features/demo/use-is-demo';
import { cn } from '@/lib/cn';
import { useErrorText } from '@/lib/use-error-text';
import {
  useClearNotifications,
  useRestoreNotifications,
  useMarkAllRead,
  useMarkRead,
  useNotifications,
} from '../api/notifications-api';
import { useNotificationText } from '../hooks/use-notification-text';

const TONE: Record<NotificationTone, { icon: LucideIcon; className: string }> = {
  success: { icon: Check, className: 'bg-success-soft text-success-soft-fg' },
  warning: { icon: Clock, className: 'bg-warning-soft text-warning-soft-fg' },
  danger: { icon: X, className: 'bg-danger-soft text-danger-soft-fg' },
  info: { icon: Info, className: 'bg-muted text-ink-muted' },
};
const UNREAD_INFO_CLASS = 'bg-surface text-primary-soft-fg';
/** 68px from the top and 16px from the inline end, as in the design; 60px and 8px on phones. */
const PANEL_PLACE = 'fixed end-4 top-17 max-phone:end-2 max-phone:top-15';
const LOADING_ROWS = 3;

function useOpenTarget() {
  const navigate = useNavigate();
  return ({ request, messageKey, params }: NotificationItem) => {
    if (request) {
      const to = request.own ? '/requests/$requestId' : '/approvals/$requestId';
      void navigate({ to, params: { requestId: request.id } });
    } else if (messageKey === 'reports.monthlyReady') void navigate({ to: '/reports' });
    else if (messageKey === 'payroll.payslipReady')
      void navigate({ to: '/my-month', search: { month: params.month } });
  };
}

function ToneIcon({ tone, unread }: { tone: NotificationTone; unread: boolean }) {
  return (
    <span
      className={cn(
        'grid size-8 flex-none place-items-center rounded-full',
        TONE[tone].className,
        unread && tone === 'info' && UNREAD_INFO_CLASS,
      )}
    >
      <Icon icon={TONE[tone].icon} />
    </span>
  );
}

function UnreadDot() {
  const { t } = useTranslation('notifications');
  return (
    <i
      role="img"
      aria-label={t('unread')}
      className="mt-2 size-2 flex-none rounded-full bg-primary"
    />
  );
}

function Row({ item, now, onOpen }: { item: NotificationItem; now: Date; onOpen: () => void }) {
  const { textOf, ageText } = useNotificationText();
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'flex w-full cursor-pointer items-start gap-3 border-0 border-t border-border bg-transparent px-4 py-3 text-start text-body-sm text-ink first:border-t-0 hover:bg-muted',
        'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
        !item.read && 'bg-primary-soft hover:bg-primary-soft hover:brightness-97',
      )}
    >
      <ToneIcon tone={item.tone} unread={!item.read} />
      <span className="min-w-0 flex-1">
        <span
          className={cn('block font-medium', !item.read && 'font-semibold text-primary-soft-fg')}
        >
          {textOf(item)}
        </span>
        <small
          className={cn(
            'block text-(length:--text-caption) text-ink-muted',
            !item.read && 'text-primary-soft-fg',
          )}
        >
          {ageText(item.at, now)}
        </small>
      </span>
      {item.read ? null : <UnreadDot />}
    </button>
  );
}

/** Clears at once and offers "Undo". Awaited, since the panel may be closed by the time an answer comes. */
function useClearWithUndo() {
  const { t } = useTranslation(['notifications', 'common']);
  const errorText = useErrorText();
  const clear = useClearNotifications();
  const restore = useRestoreNotifications();
  const failed = (error: unknown) => notify.danger(errorText(error));
  const undo = () => {
    restore.mutateAsync(undefined).catch(failed);
  };
  return () => {
    clear
      .mutateAsync(undefined)
      .then(
        () => notify.success(t('cleared'), undefined, { label: t('common:undo'), onSelect: undo }),
        failed,
      );
  };
}

function PanelHeader({ count }: { count: number }) {
  const { t } = useTranslation(['notifications', 'common']);
  const markAll = useMarkAllRead();
  const clear = useClearWithUndo();
  // Shared accounts: one visitor would clear what the next one came to see.
  const isDemo = useIsDemo();
  const nothingToDo = count === 0 || isDemo;
  return (
    <div className="flex items-center justify-between border-b border-border px-4 py-3.5">
      <b>{t('common:notifications')}</b>
      <div className="flex items-center gap-1">
        <LinkButton
          disabled={nothingToDo}
          onClick={() => {
            markAll.mutate(undefined);
          }}
        >
          {t('markAllRead')}
        </LinkButton>
        <span aria-hidden="true" className="text-ink-muted">
          ·
        </span>
        <LinkButton disabled={nothingToDo} onClick={clear}>
          {t('clear')}
        </LinkButton>
      </div>
    </div>
  );
}

function LoadingRows() {
  return (
    <div aria-busy="true" className="grid gap-4 p-4">
      {Array.from({ length: LOADING_ROWS }, (_, index) => (
        <Skeleton key={index} className="h-8 w-full" />
      ))}
    </div>
  );
}

function PanelBody({ onOpen }: { onOpen: (item: NotificationItem) => void }) {
  const { t } = useTranslation(['notifications', 'common']);
  const [now] = useState(() => new Date());
  const query = useNotifications();
  if (query.isPending) return <LoadingRows />;
  if (query.isError)
    return (
      <LoadError
        title={t('errorTitle')}
        body={t('errorBody')}
        retryLabel={t('common:retry')}
        onRetry={() => void query.refetch()}
      />
    );
  if (query.data.items.length === 0)
    return <EmptyState icon={Bell} title={t('emptyTitle')} description={t('emptyBody')} />;
  return query.data.items.map((item) => (
    <Row
      key={item.id}
      item={item}
      now={now}
      onOpen={() => {
        onOpen(item);
      }}
    />
  ));
}

function Panel({ onClose }: { onClose: () => void }) {
  const markRead = useMarkRead();
  const isDemo = useIsDemo();
  const openTarget = useOpenTarget();
  const count = useNotifications().data?.items.length ?? 0;
  return (
    <>
      <PanelHeader count={count} />
      <div className="overflow-auto rounded-b-xl">
        <PanelBody
          onOpen={(item) => {
            if (!item.read && !isDemo) markRead.mutate(item.id);
            onClose();
            openTarget(item);
          }}
        />
      </div>
    </>
  );
}

export function NotificationsPopover({ trigger }: { trigger: ReactElement }) {
  const { t } = useTranslation();
  return (
    <Popover trigger={trigger} label={t('notifications')} anchorClassName={PANEL_PLACE}>
      {(close) => <Panel onClose={close} />}
    </Popover>
  );
}
