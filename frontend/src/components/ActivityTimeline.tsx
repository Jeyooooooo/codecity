import { Area, AreaChart, CartesianGrid, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts'
import { formatCount, formatDate, formatNumber } from '../format'
import { colors, fonts } from '../theme'
import type { WeekOfCommits } from '../weeks'

const AXIS_WIDTH = 34
const RIGHT_MARGIN = 4

/** Commits per week. With the chart focused, the arrow keys move from week to week. */
export function ActivityTimeline({ weeks }: { weeks: WeekOfCommits[] }) {
  // A step needs two points to have a width.
  const data = weeks.length === 1 ? [weeks[0], weeks[0]] : weeks
  return (
    <>
      <AreaChart
        responsive
        data={data}
        title="Commits per week"
        style={{ width: '100%', height: 130 }}
        margin={{ top: 8, right: RIGHT_MARGIN, bottom: 2, left: 0 }}
      >
        <CartesianGrid vertical={false} stroke={colors.mist} />
        <XAxis dataKey="start" hide />
        <YAxis
          width={AXIS_WIDTH}
          allowDecimals={false}
          tickCount={3}
          axisLine={false}
          tickLine={false}
          tick={{ fill: colors.moss, fontFamily: fonts.sans, fontSize: 14 }}
          tickFormatter={formatNumber}
        />
        <Tooltip
          content={WeekTooltip}
          cursor={{ stroke: colors.ink, strokeWidth: 1 }}
          isAnimationActive={false}
        />
        <Area
          type="step"
          dataKey="commits"
          stroke={colors.sign}
          strokeWidth={2}
          fill={colors.sea}
          fillOpacity={0.7}
          activeDot={{ r: 4, fill: colors.pin, stroke: colors.paper, strokeWidth: 2 }}
          isAnimationActive={false}
        />
      </AreaChart>
      <p
        className="flex justify-between text-note text-moss tabular-nums"
        style={{ paddingLeft: AXIS_WIDTH, paddingRight: RIGHT_MARGIN }}
      >
        <span>{formatDate(new Date(weeks[0].start))}</span>
        {weeks.length > 1 && <span>{formatDate(new Date(weeks[weeks.length - 1].start))}</span>}
      </p>
    </>
  )
}

function WeekTooltip({ active, payload }: TooltipContentProps) {
  const week = payload?.[0]?.payload as WeekOfCommits | undefined
  if (!active || !week) return null
  return (
    <div
      role="status"
      className="rounded bg-ink px-3 pt-2 pb-1.5 text-note leading-snug text-paper tabular-nums"
    >
      <p>{formatCount(week.commits, 'commit')}</p>
      <p>Week of {formatDate(new Date(week.start))}</p>
    </div>
  )
}
