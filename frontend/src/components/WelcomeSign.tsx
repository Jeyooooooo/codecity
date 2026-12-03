import { formatCount, formatDate } from '../format'
import type { Analysis } from '../types/analysis'

/** The sign at the edge of town, with a small plate below it for the details. */
export function WelcomeSign({ analysis }: { analysis: Analysis }) {
  const { repo, commit, analyzedAt, summary } = analysis
  return (
    <div className="flex flex-col items-start gap-1.5">
      <div className="w-full sign px-6 pt-6 pb-5">
        <h1 className="leading-tight">
          <span className="block text-lead font-semibold">Welcome to</span>
          <span className="block text-title leading-[1.1] font-extrabold wrap-anywhere">
            {repo.slice(repo.indexOf('/') + 1)}
          </span>
        </h1>
        <p className="mt-2 leading-tight tabular-nums">
          Population {formatCount(summary.files, 'file')}
          <br />
          {formatCount(summary.lines, 'line')} in total
        </p>
      </div>
      <p className="rounded bg-paper px-4 pt-2.5 pb-2 text-note leading-snug tabular-nums">
        <a
          href={`https://github.com/${repo}`}
          className="font-semibold wrap-anywhere underline decoration-2 underline-offset-3 hover:text-pin"
        >
          {repo}
        </a>{' '}
        at commit <span className="font-mono">{commit}</span>, analyzed {formatDate(analyzedAt)}.
        {summary.historyTruncated &&
          ` History truncated to the latest ${formatCount(summary.commitsAnalyzed, 'commit')}.`}
      </p>
    </div>
  )
}

/** The same on one line, for small screens. */
export function WelcomeLine({ analysis }: { analysis: Analysis }) {
  const { repo, commit, summary } = analysis
  return (
    <div className="flex items-baseline gap-3 sign px-4 pt-3.5 pb-3 text-note leading-tight whitespace-nowrap tabular-nums">
      <h1 className="truncate text-body font-extrabold">{repo}</h1>
      <span className="ml-auto">{formatCount(summary.files, 'file')}</span>
      <span className="font-mono">{commit}</span>
    </div>
  )
}
