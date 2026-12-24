// Attendance rate per working day as a line. In Arabic time runs from right to left and the percentages stand on
// the right. The last day carries its value; the others show theirs on hover or with the arrow keys.
import type { AttendanceReport } from '@hrflow/shared';
import { useTranslation } from 'react-i18next';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type DotItemDotProps,
  type TooltipContentProps,
  type XAxisTickContentProps,
  type YAxisTickContentProps,
} from 'recharts';
import { useLocale } from '@/app/providers/locale-provider';
import { formatIsoDate } from '@/lib/calendar-format';
import { dateTicks, RATE_TICKS } from '../trend-scale';

/** The design draws the chart in a 720 by 280 box with these gutters; across the page it stays 200 to 320px high. */
const PLOT_BOX =
  // Larger text may reach over the gutters into the card's padding instead of being cut off.
  'aspect-[18/7] max-h-80 min-h-50 w-full [&_.recharts-surface]:overflow-visible';
const MARGIN = { top: 20, left: 0, right: 0, bottom: 0 };
const EDGE = 20;
const RATE_AXIS_WIDTH = 44;
const DATE_AXIS_HEIGHT = 34;
const RATE_LABEL_GAP = 8;
const LABEL_BASELINE_SHIFT = 4;
const DATE_LABEL_BASELINE = 24;
const LAST_DOT_RADIUS = 5;
const LAST_LABEL_LIFT = 12;
const LABEL_CLASS = 'fill-ink-muted text-micro';

type Trend = AttendanceReport['trend'];

function TrendTooltip({ active, payload, label }: TooltipContentProps) {
  const { locale } = useLocale();
  const value = payload[0]?.value;
  if (!active || value === undefined) return null;
  return (
    <div className="grid rounded-md border border-border bg-surface px-2.5 py-1.5 text-caption leading-4 whitespace-nowrap shadow-md">
      <b className="text-ui">{String(value)}%</b>
      <span className="text-ink-muted">{formatIsoDate(String(label), locale)}</span>
    </div>
  );
}

function RateLabel({ x, y, payload, rtl }: YAxisTickContentProps & { rtl: boolean }) {
  return (
    <text
      x={Number(x) + (rtl ? RATE_LABEL_GAP : -RATE_LABEL_GAP)}
      y={Number(y) + LABEL_BASELINE_SHIFT}
      direction="ltr"
      textAnchor={rtl ? 'start' : 'end'}
      className={LABEL_CLASS}
    >
      {String(payload.value)}%
    </text>
  );
}

function DateLabel({ x, y, payload }: XAxisTickContentProps) {
  const { locale } = useLocale();
  return (
    <text x={x} y={Number(y) + DATE_LABEL_BASELINE} textAnchor="middle" className={LABEL_CLASS}>
      {formatIsoDate(String(payload.value), locale, true)}
    </text>
  );
}

function LastDayDot({ cx, cy, value }: { cx: number; cy: number; value: number }) {
  return (
    <g>
      <circle
        cx={cx}
        cy={cy}
        r={LAST_DOT_RADIUS}
        strokeWidth={2}
        className="fill-primary stroke-surface"
      />
      <text
        x={cx}
        y={cy - LAST_LABEL_LIFT}
        direction="ltr"
        textAnchor="middle"
        className="fill-ink text-micro font-bold"
      >
        {value}%
      </text>
    </g>
  );
}

/** Every tick is drawn, without marks, and labels are placed from the edge of the plot itself. */
const BARE_AXIS = {
  interval: 0,
  axisLine: false,
  tickLine: false,
  tickSize: 0,
  tickMargin: 0,
} as const;

// Plain functions, not components: Recharts looks for its own axis elements among the chart's children.
function dateAxis(trend: Trend, rtl: boolean) {
  return (
    <XAxis
      {...BARE_AXIS}
      dataKey="date"
      reversed={rtl}
      height={DATE_AXIS_HEIGHT}
      ticks={dateTicks(trend.map((point) => point.date))}
      tick={DateLabel}
    />
  );
}

function rateAxis(rtl: boolean) {
  return (
    <YAxis
      {...BARE_AXIS}
      orientation={rtl ? 'right' : 'left'}
      width={RATE_AXIS_WIDTH}
      domain={[0, 100]}
      ticks={RATE_TICKS}
      tick={(props: YAxisTickContentProps) => <RateLabel {...props} rtl={rtl} />}
    />
  );
}

export function TrendChart({ trend }: { trend: Trend }) {
  const { t } = useTranslation('reports');
  const { dir } = useLocale();
  const rtl = dir === 'rtl';
  const last = trend.length - 1;
  const dot = ({ cx, cy, index, key }: DotItemDotProps) =>
    index === last && cx !== undefined && cy !== undefined ? (
      <LastDayDot key={key} cx={cx} cy={cy} value={trend[last]?.rate ?? 0} />
    ) : (
      <g key={key} />
    );
  return (
    <div role="group" aria-label={t('trendChart')} className={PLOT_BOX}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={trend} margin={{ ...MARGIN, [rtl ? 'left' : 'right']: EDGE }}>
          <CartesianGrid vertical={false} className="stroke-border" stroke="inherit" />
          {dateAxis(trend, rtl)}
          {rateAxis(rtl)}
          <Tooltip
            content={TrendTooltip}
            cursor={{ stroke: 'var(--border-strong)' }}
            isAnimationActive={false}
          />
          <Line
            type="linear"
            dataKey="rate"
            stroke="var(--primary)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            isAnimationActive={false}
            dot={dot}
            activeDot={{ r: LAST_DOT_RADIUS }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
