// Brand panel beside the auth card (prototype `auth-hero`): headline, three product points, a sample
// check-in card and the clock rings. Fills the viewport height; hidden below 1100px, trimmed on short screens.
import { Calendar, ChartNoAxesColumn, Check, MapPin, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/ui/icon';
import { isolateLtr } from '@/lib/bidi';

/** The design's sample check-in card always shows this time. */
const SAMPLE_CHECK_IN_TIME = '08:52';

function ClockRings() {
  return (
    <svg
      viewBox="0 0 400 400"
      aria-hidden="true"
      className="absolute -end-20 -bottom-20 size-140 text-hero-fg opacity-16"
    >
      <g fill="none" stroke="currentColor" strokeWidth="1.5">
        <circle cx="200" cy="200" r="60" />
        <circle cx="200" cy="200" r="110" />
        <circle cx="200" cy="200" r="160" />
        <circle cx="200" cy="200" r="210" />
      </g>
      <path
        d="M200 200V140 M200 200l40 24"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

function HeroPoint({ icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <li className="flex items-center gap-3">
      <span className="grid size-8.5 place-items-center rounded-md bg-hero-fg text-hero">
        <Icon icon={icon} />
      </span>
      <span>{label}</span>
    </li>
  );
}

function SampleCheckIn() {
  const { t } = useTranslation('auth');
  return (
    <div
      data-compact-hide
      className="mt-4 flex w-fit items-center gap-3 rounded-lg bg-surface px-4 py-3.5 text-ink shadow-lg"
    >
      <span className="grid size-9 place-items-center rounded-full bg-success text-success-fg">
        <Icon icon={Check} />
      </span>
      <div className="grid leading-[1.35]">
        <b>{t('heroCheckedIn', { time: isolateLtr(SAMPLE_CHECK_IN_TIME) })}</b>
        <small className="text-body-sm leading-[1.35] text-ink-muted">{t('heroInsideZone')}</small>
      </div>
    </div>
  );
}

export function AuthHero() {
  const { t } = useTranslation('auth');
  return (
    <aside
      aria-label="HRFlow"
      className="relative grid min-h-0 items-center overflow-hidden bg-hero p-(--auth-hero-pad) text-hero-fg max-wide:hidden"
    >
      <ClockRings />
      <div className="relative grid max-w-115 gap-4">
        <h2 className="m-0 text-hero-title">{t('heroTitle')}</h2>
        <p data-compact-hide className="m-0 text-hero-body text-hero-muted">
          {t('heroBody')}
        </p>
        <ul className="m-0 mt-2 grid list-none gap-3 p-0">
          <HeroPoint icon={MapPin} label={t('heroGeofence')} />
          <HeroPoint icon={Calendar} label={t('heroLeave')} />
          <HeroPoint icon={ChartNoAxesColumn} label={t('heroReports')} />
        </ul>
        <SampleCheckIn />
      </div>
    </aside>
  );
}
