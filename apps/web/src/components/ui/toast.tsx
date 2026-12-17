// Toasts from bundle.css `toast` rendered through Sonner: past-tense title, optional detail, close button.
// Mount <Toaster /> once; call notify.success('Request submitted', 'Sent to Sara Ali for review.').
import { Check, Info, TriangleAlert, X, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast, Toaster as SonnerToaster } from 'sonner';
import { useLocale } from '@/app/providers/locale-provider';
import { useTheme } from '@/app/providers/theme-provider';
import { cn } from '@/lib/cn';
import { Icon } from './icon';
import { phoneOffset, useToastInsets } from './toast-insets';
import { IconButton } from './icon-button';

export type ToastTone = 'success' | 'warning' | 'danger' | 'info';

const TOAST_DURATION_MILLISECONDS = 4000;

const LEAD: Record<ToastTone, { icon: LucideIcon; className: string }> = {
  success: { icon: Check, className: 'text-success' },
  warning: { icon: TriangleAlert, className: 'text-warning' },
  danger: { icon: TriangleAlert, className: 'text-danger' },
  info: { icon: Info, className: 'text-ink' },
};

interface ToastCardProps {
  tone: ToastTone;
  title: string;
  description?: string;
  closeLabel: string;
  onClose: () => void;
  className?: string;
}

export function ToastCard({
  tone,
  title,
  description,
  closeLabel,
  onClose,
  className,
}: ToastCardProps) {
  const lead = LEAD[tone];
  return (
    <div
      className={cn(
        'flex min-w-toast-min max-w-toast-max items-start gap-3 rounded-lg border border-border bg-surface px-3.5 py-3 text-ui leading-ltr text-ink shadow-lg',
        className,
      )}
    >
      <Icon icon={lead.icon} className={cn('mt-0.5', lead.className)} />
      <div className="min-w-0 flex-1">
        <b className="block font-semibold">{title}</b>
        {description ? (
          <span className="text-body-sm leading-ltr text-ink-muted">{description}</span>
        ) : null}
      </div>
      <IconButton label={closeLabel} size="sm" onClick={onClose}>
        <Icon icon={X} />
      </IconButton>
    </div>
  );
}

function ToastFromSonner(
  props: Omit<ToastCardProps, 'closeLabel' | 'onClose'> & { id: string | number },
) {
  const { t } = useTranslation();
  return <ToastCard {...props} closeLabel={t('close')} onClose={() => toast.dismiss(props.id)} />;
}

function show(tone: ToastTone, title: string, description?: string) {
  return toast.custom(
    (id) => <ToastFromSonner id={id} tone={tone} title={title} description={description} />,
    {
      duration: TOAST_DURATION_MILLISECONDS,
    },
  );
}

export const notify = {
  success: (title: string, description?: string) => show('success', title, description),
  warning: (title: string, description?: string) => show('warning', title, description),
  danger: (title: string, description?: string) => show('danger', title, description),
  info: (title: string, description?: string) => show('info', title, description),
};

/**
 * Toasts rise from the bottom inline-start corner of the content area: the prototype's corner, moved
 * past the sidebar so its user block stays visible; on phones they sit above the bottom navigation.
 */
export function Toaster() {
  const { t } = useTranslation();
  const insets = useToastInsets();
  const { dir } = useLocale();
  const { theme } = useTheme();
  return (
    <SonnerToaster
      dir={dir}
      theme={theme}
      position={dir === 'rtl' ? 'bottom-right' : 'bottom-left'}
      gap={8}
      offset={{ bottom: insets.bottom, left: insets.left, right: insets.right }}
      mobileOffset={phoneOffset(insets)}
      containerAriaLabel={t('notifications')}
      toastOptions={{ unstyled: true }}
    />
  );
}
