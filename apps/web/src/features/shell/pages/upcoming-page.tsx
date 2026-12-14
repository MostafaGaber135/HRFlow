// Stand-in for a menu destination whose screen belongs to a later phase: the design's page header with the
// screen's name and a line naming the phase that builds it. Each one is replaced when its phase lands.
import { useTranslation } from 'react-i18next';
import type { ShellLabelKey } from '../navigation';

export function UpcomingPage({ titleKey, phase }: { titleKey: ShellLabelKey; phase: number }) {
  const { t } = useTranslation('shell');
  return (
    <div className="mb-5 max-phone:mb-3.5">
      <h2 className="m-0 text-title-lg max-phone:text-title-phone">{t(titleKey)}</h2>
      <p className="m-0 mt-0.5 text-body-sm text-ink-muted">{t('comingInPhase', { phase })}</p>
    </div>
  );
}
