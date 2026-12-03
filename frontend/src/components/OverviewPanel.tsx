import { useMemo, type ReactNode } from 'react'
import { formatCount, formatDate, formatNumber } from '../format'
import type { Analysis } from '../types/analysis'
import { fillWeeks, type WeekOfCommits } from '../weeks'
import { ActivityTimeline } from './ActivityTimeline'
import { LanguageChart } from './LanguageChart'
import { Panel } from './Panel'

interface OverviewPanelProps {
  id: string
  analysis: Analysis
  onClose: () => void
}

/** The repository as a whole: totals, languages, and activity over time. */
export default function OverviewPanel({ id, analysis, onClose }: OverviewPanelProps) {
  const { summary, timeline } = analysis
  const weeks = useMemo(() => fillWeeks(timeline), [timeline])
  const stats = [
    ['Files', summary.files],
    ['Lines', summary.lines],
    ['Commits read', summary.commitsAnalyzed],
    ['Languages', summary.languages.filter(({ language }) => language !== 'Other').length],
  ] as const
  return (
    <Panel id={id} title="Overview" closeLabel="Close overview" onClose={onClose}>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 tabular-nums">
        {stats.map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="text-note leading-tight text-moss">{label}</dt>
            <dd className="text-title leading-tight font-extrabold">{formatNumber(value)}</dd>
          </div>
        ))}
      </dl>
      {summary.lines > 0 && (
        <Section title="Languages by share of lines">
          <LanguageChart summary={summary} />
        </Section>
      )}
      {weeks.length > 0 && (
        <Section title="Commits per week">
          <p className="mb-2 text-note text-moss">
            {busiestWeek(weeks)}
            {summary.historyTruncated &&
              ` Covers the latest ${formatCount(summary.commitsAnalyzed, 'commit')} only.`}
          </p>
          <ActivityTimeline weeks={weeks} />
        </Section>
      )}
    </Panel>
  )
}

function busiestWeek(weeks: WeekOfCommits[]): string {
  const busiest = weeks.reduce((best, week) => (week.commits > best.commits ? week : best))
  return `Busiest in the week of ${formatDate(new Date(busiest.start))}, with ${formatCount(busiest.commits, 'commit')}.`
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-7">
      <h3 className="mb-2 text-lead font-bold">{title}</h3>
      {children}
    </section>
  )
}
