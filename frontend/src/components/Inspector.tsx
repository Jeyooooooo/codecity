import { formatDate, formatNumber } from '../format'
import type { FileNode, Summary } from '../types/analysis'
import { FilePath } from './FilePath'
import { Panel } from './Panel'

interface InspectorProps {
  file: FileNode
  summary: Summary
  onClose: () => void
}

/** The details of the selected building's file. */
export function Inspector({ file, summary, onClose }: InspectorProps) {
  // Files without changes in a shortened history changed at some unknown time before it.
  const changedEarlier = summary.historyTruncated && file.changes === 0
  const rows = [
    ['Language', file.language],
    ['Lines', formatNumber(file.lines)],
    ['Changes', formatNumber(file.changes)],
    ['Last modified', `${formatDate(file.lastModified)}${changedEarlier ? ' or earlier' : ''}`],
    ['Contributors', formatNumber(file.contributors)],
    ['Hotspot score', `${file.hotspot.toFixed(2)} out of 1`],
  ]
  return (
    <Panel
      title={
        <span className="text-body font-medium font-stretch-normal">
          <FilePath path={file.path} />
        </span>
      }
      closeLabel="Close file details"
      onClose={onClose}
      takesFocus
      className="max-h-full animate-slide-in motion-reduce:animate-none"
    >
      <dl className="tabular-nums">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 py-1">
            <dt className="text-survey">{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {summary.historyTruncated && (
        <p className="mt-2 border-t border-survey/40 pt-2 text-note text-survey">
          Changes and contributors cover the latest {formatNumber(summary.commitsAnalyzed)} commits.
        </p>
      )}
    </Panel>
  )
}
