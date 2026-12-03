import type { ReactNode } from 'react'
import { formatCount, formatDate, formatNumber } from '../format'
import type { Analysis } from '../types/analysis'

/** What's being shown, laid out like the title block in the corner of an architectural drawing. */
export function TitleBlock({ analysis }: { analysis: Analysis }) {
  const { repo, commit, analyzedAt, summary } = analysis
  return (
    <dl
      aria-label="About this city"
      // The gaps show the background color, which draws the lines between the cells.
      className="grid w-104 max-w-full grid-cols-3 gap-px rounded border border-survey bg-survey/60 tabular-nums"
    >
      <Cell label="Repository" className="col-span-2">
        <a
          href={`https://github.com/${repo}`}
          className="font-semibold wrap-anywhere font-stretch-expanded decoration-survey underline-offset-4 hover:underline"
        >
          {repo}
        </a>
      </Cell>
      <Cell label="Commit">
        <span className="font-mono">{commit}</span>
      </Cell>
      <Cell label="Analyzed">{formatDate(analyzedAt)}</Cell>
      <Cell label="Files">{formatNumber(summary.files)}</Cell>
      <Cell label="Lines">{formatNumber(summary.lines)}</Cell>
      {summary.historyTruncated && (
        <Cell label="History truncated" className="col-span-3">
          Only the latest {formatCount(summary.commitsAnalyzed, 'commit')} were read
        </Cell>
      )}
    </dl>
  )
}

interface CellProps {
  label: string
  className?: string
  children: ReactNode
}

function Cell({ label, className = '', children }: CellProps) {
  return (
    <div className={`bg-plan-deep px-3 py-1.5 ${className}`}>
      <dt className="text-note text-survey">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

/** The same block on one line, for small screens. */
export function TitleLine({ analysis }: { analysis: Analysis }) {
  const { repo, commit, summary } = analysis
  return (
    <p className="flex items-baseline gap-3 rounded border border-survey bg-plan-deep px-3 py-1.5 text-note whitespace-nowrap tabular-nums">
      <span className="truncate font-semibold">{repo}</span>
      <span className="ml-auto font-mono text-survey">{commit}</span>
      <span className="text-survey">{formatCount(summary.files, 'file')}</span>
    </p>
  )
}
