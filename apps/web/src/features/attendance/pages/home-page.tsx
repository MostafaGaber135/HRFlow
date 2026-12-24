// Screen 03, Home (att.self): greeting and date, the check-in and "Today" cards, leave balances, the monthly
// attendance calendar and recent requests. Every time shown comes from the server clock in the company zone.
import type { LeaveOverview, TodayAttendance } from '@hrflow/shared';
import { Link } from '@tanstack/react-router';
import { CalendarRange, Plus, RefreshCw, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/app/providers/locale-provider';
import { AttendanceCalendar } from '@/components/hr/attendance-calendar';
import { EmptyState } from '@/components/hr/empty-state';
import { LeaveBalanceCards } from '@/components/hr/leave-balance-cards';
import { useDismissedReminder } from '@/components/hr/dismissed-reminder';
import { LeaveReminders } from '@/components/hr/leave-reminders';
import { RecentRequests } from '@/components/hr/recent-requests';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Icon } from '@/components/ui/icon';
import { Skeleton } from '@/components/ui/skeleton';
import { useCan } from '@/features/authorization/can';
import { useSessionStore } from '@/features/auth/session-store';
import { formatIsoDate, shiftMonth, weekdayName } from '@/lib/calendar-format';
import { useLeaveOverview, useMonthAttendance, useTodayAttendance } from '../api/attendance-api';
import { AttendanceCards } from '../components/home-sections';
import { greetingKey } from '../hooks/home-display';
import { useServerClock } from '../hooks/use-server-clock';

function HomeHeader({ today, now }: { today: TodayAttendance; now: Date | undefined }) {
  const { t } = useTranslation('attendance');
  const { locale } = useLocale();
  const canRequest = useCan('lv.req');
  const fullName = useSessionStore((state) => state.session?.user.name[locale] ?? '');
  const greeting = t(greetingKey(now ?? new Date(today.serverTime), today.timeZone));
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-4 max-phone:mb-3.5">
      <div>
        <h1 className="m-0 text-title-lg max-phone:text-title-phone">
          {t('greeting', { greeting, name: fullName.split(' ')[0] ?? '' })}
        </h1>
        <p className="m-0 mt-0.5 text-body-sm text-ink-muted">
          {t('todayLine', {
            weekday: weekdayName(today.date, locale),
            date: formatIsoDate(today.date, locale),
          })}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <Link to="/my-month">
            <Icon icon={CalendarRange} />
            {t('myMonth')}
          </Link>
        </Button>
        {canRequest ? (
          <Button asChild>
            <Link to="/leave/new">
              <Icon icon={Plus} />
              {t('requestLeave')}
            </Link>
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function HomeReminder({ overview }: { overview: LeaveOverview }) {
  const { year, warnings, toSettle } = overview;
  const [closed, close] = useDismissedReminder([year, ...warnings, toSettle].join(' '));
  if (closed) return null;
  return <LeaveReminders warnings={warnings} toSettle={toSettle} onDismiss={close} />;
}

function LeaveSection() {
  const { t } = useTranslation('attendance');
  const overview = useLeaveOverview();
  const canRequest = useCan('lv.req');
  if (overview.isPending) return <Skeleton className="h-36 w-full" />;
  if (overview.isError) return null;
  return (
    <div className="grid gap-3">
      <HomeReminder overview={overview.data} />
      <LeaveBalanceCards
        balances={overview.data.balances}
        annualStartsOn={overview.data.annualStartsOn}
      />
      {canRequest ? (
        <Link
          to="/leave/balances"
          className="tap hidden justify-self-end text-ui-sm font-semibold text-primary hover:underline max-phone:block focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {t('allBalances')}
        </Link>
      ) : null}
    </div>
  );
}

function RecentSection() {
  const overview = useLeaveOverview();
  if (overview.isPending) return <Skeleton className="h-80 w-full" />;
  return <RecentRequests requests={overview.data?.recent ?? []} />;
}

function CalendarSection({ today }: { today: TodayAttendance }) {
  const [offset, setOffset] = useState(0);
  const month = shiftMonth(today.date.slice(0, 7), offset);
  const data = useMonthAttendance(month);
  return (
    <AttendanceCalendar
      month={month}
      data={data.data}
      onMonthChange={(step) => {
        setOffset((current) => current + step);
      }}
    />
  );
}

function HomeLoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation(['attendance', 'team']);
  return (
    <Card>
      <EmptyState
        tone="error"
        icon={TriangleAlert}
        title={t('loadError')}
        description={t('team:errorBody')}
        action={
          <Button variant="outline" size="sm" onClick={onRetry}>
            <Icon icon={RefreshCw} />
            {t('team:retry')}
          </Button>
        }
      />
    </Card>
  );
}

export function HomePage() {
  const today = useTodayAttendance();
  const now = useServerClock(today.data?.serverTime);
  if (today.isPending) return <Skeleton className="h-96 w-full" />;
  if (today.isError) return <HomeLoadError onRetry={() => void today.refetch()} />;
  return (
    <>
      <HomeHeader today={today.data} now={now} />
      <div className="grid grid-cols-12 gap-5 max-phone:gap-3.5">
        <AttendanceCards today={today.data} now={now} />
        <div className="col-span-12">
          <LeaveSection />
        </div>
        <div className="col-span-7 max-wide:col-span-12">
          <CalendarSection today={today.data} />
        </div>
        <div className="col-span-5 max-wide:col-span-12">
          <RecentSection />
        </div>
      </div>
    </>
  );
}
