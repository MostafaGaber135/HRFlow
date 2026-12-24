// Home's check-in card: the live server clock, working hours, the office-zone status and the round button.
// The prototype's "Simulate: outside the office zone" switch is a demo control and is not part of the app; the
// card keeps the height that row gave it (min-h-61 = 246px) so the cards below sit where the design puts them.
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Card } from '@/components/ui/card';
import { CheckInButton, type CheckInButtonState } from './check-in-button';

export interface ClockFace {
  hoursMinutes: string;
  seconds: string;
  meridiem: string;
}

interface CheckInCardProps {
  clock: ClockFace | undefined;
  workingHours: string;
  locationBadge: ReactNode;
  button: { state: CheckInButtonState; label: string; onClick?: () => void; busy?: boolean };
  /** Shown under the button when checking in is not possible yet (outside the zone, no location). */
  hint?: string;
}

function BigClock({ clock }: { clock: ClockFace | undefined }) {
  return (
    <div
      dir="ltr"
      aria-live="off"
      className="flex items-baseline justify-start gap-1.5 text-[3.5rem] leading-[4rem] font-bold tracking-[-0.02em] tabular-nums rtl:justify-end max-phone:justify-center max-phone:text-[2.75rem] max-phone:leading-[3.25rem]"
    >
      <span>{clock?.hoursMinutes ?? '--:--'}</span>
      <small className="text-[1.375rem] font-semibold text-ink-muted">
        :{clock?.seconds ?? '--'}
      </small>
      <small className="text-[1.375rem] font-semibold text-ink-muted">{clock?.meridiem}</small>
    </div>
  );
}

export function CheckInCard({
  clock,
  workingHours,
  locationBadge,
  button,
  hint,
}: CheckInCardProps) {
  const { t } = useTranslation('attendance');
  return (
    <Card className="@container h-full">
      {/* The button goes under the clock where the card, not the screen, is too narrow for both (a tablet with the menu open). */}
      <div className="grid h-full min-h-61 grid-cols-[1fr_auto] items-center gap-6 p-7 max-phone:min-h-0 max-phone:grid-cols-1 max-phone:justify-items-center max-phone:gap-4 max-phone:p-5 max-phone:text-center @max-[29rem]:grid-cols-1 @max-[29rem]:justify-items-center @max-[29rem]:text-center">
        <div className="self-start max-phone:grid max-phone:justify-items-center max-phone:self-auto @max-[29rem]:grid @max-[29rem]:justify-items-center">
          <div className="text-body-sm font-semibold text-ink-muted">{t('timeNow')}</div>
          <BigClock clock={clock} />
          <div className="text-body-sm text-ink-muted">{workingHours}</div>
          <div className="mt-3 flex flex-wrap items-center gap-2">{locationBadge}</div>
        </div>
        <div className="grid justify-items-center gap-2.5">
          <CheckInButton {...button} />
          {hint ? (
            <p role="status" className="m-0 max-w-47.5 text-center text-caption text-danger">
              {hint}
            </p>
          ) : null}
        </div>
      </div>
    </Card>
  );
}
