import { KINDS } from '../city/kinds'
import type { Building } from '../city/layout'
import { formatCount, formatDate, formatNumber } from '../format'
import type { Summary } from '../types/analysis'
import { FilePath } from './FilePath'
import { FilePurpose } from './FilePurpose'
import { KindIcon } from './KindIcon'
import { Panel } from './Panel'

interface InspectorProps {
  building: Building
  summary: Summary
  onClose: () => void
}

/** The details of the selected building's file. */
export function Inspector({ building, summary, onClose }: InspectorProps) {
  const { file, kind } = building
  // Files without changes in a shortened history changed at some unknown time before it.
  const changedEarlier = summary.historyTruncated && file.changes === 0
  return (
    <Panel
      title={<FilePath path={file.path} />}
      closeLabel="Close file details"
      onClose={onClose}
      takesFocus
      className="max-h-full shrink-0 animate-slide-in motion-reduce:animate-none"
    >
      <p className="flex items-end gap-2.5 leading-tight">
        <KindIcon kind={kind} />
        <span>
          {file.language}, {KINDS[kind].label.toLowerCase()}
        </span>
      </p>
      <div className="mt-4">
        <FilePurpose file={file} />
      </div>
      <dl className="mt-5 flex gap-7 tabular-nums">
        <Figure label="lines" value={formatNumber(file.lines)} />
        <Figure label={file.changes === 1 ? 'change' : 'changes'} value={formatNumber(file.changes)} />
        <Figure label="hotspot score" value={file.hotspot.toFixed(2)} />
      </dl>
      <p className="mt-4">
        Last modified {formatDate(file.lastModified)}
        {changedEarlier && ' or earlier'}. {formatCount(file.contributors, 'contributor')}
        {summary.historyTruncated &&
          ` in the latest ${formatNumber(summary.commitsAnalyzed)} commits`}
        .
      </p>
    </Panel>
  )
}

/** Written as label then value for screen readers, but shown with the value on top. */
function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-note leading-tight text-moss">{label}</dt>
      <dd className="text-title leading-tight font-extrabold">{value}</dd>
    </div>
  )
}
