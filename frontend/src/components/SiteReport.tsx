import { fileName, folderOf, formatCount } from '../format'
import type { Hotspot } from '../types/analysis'
import { Panel } from './Panel'

interface SiteReportProps {
  id: string
  hotspots: Hotspot[]
  selectedPath: string | null
  onPick: (path: string) => void
  onClose: () => void
}

/** The hotspot ranking. Picking a file moves the camera to its building. */
export function SiteReport({ id, hotspots, selectedPath, onPick, onClose }: SiteReportProps) {
  return (
    <Panel id={id} title="Site report" closeLabel="Close site report" onClose={onClose}>
      {hotspots.length === 0 ? (
        <p className="text-survey">No hotspots. None of these files changed in the commits read.</p>
      ) : (
        <>
          <p className="text-note text-survey">
            Hotspots are long files that change often. Maintenance problems tend to collect there.
          </p>
          <ol className="-mx-2 mt-2">
            {hotspots.map(({ path, hotspot, lines, changes }, i) => (
              <li key={path}>
                <button
                  type="button"
                  aria-current={path === selectedPath || undefined}
                  onClick={() => onPick(path)}
                  className="group flex w-full cursor-pointer gap-3 rounded px-2 py-1.5 text-left tabular-nums hover:bg-plan focus-visible:-outline-offset-2 aria-[current]:bg-plan"
                >
                  <span className="w-5 shrink-0 text-survey group-aria-[current]:text-flag">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-mono">{fileName(path)}</span>
                    <span className="block truncate font-mono text-note text-survey">
                      {folderOf(path) || 'top level'}
                    </span>
                    <span className="flex gap-3 text-note text-survey">
                      <span>{formatCount(lines, 'line')}</span>
                      <span>{formatCount(changes, 'change')}</span>
                    </span>
                  </span>
                  <span>
                    <span className="sr-only">Hotspot score </span>
                    {hotspot.toFixed(2)}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </>
      )}
    </Panel>
  )
}
