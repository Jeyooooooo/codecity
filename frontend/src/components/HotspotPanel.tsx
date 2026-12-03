import { fileName, folderOf, formatCount } from '../format'
import type { Hotspot } from '../types/analysis'
import { Panel } from './Panel'

interface HotspotPanelProps {
  id: string
  hotspots: Hotspot[]
  selectedPath: string | null
  onPick: (path: string) => void
  onClose: () => void
}

/** The hotspot ranking. Picking a file moves the camera to its building. */
export function HotspotPanel({ id, hotspots, selectedPath, onPick, onClose }: HotspotPanelProps) {
  return (
    <Panel id={id} title="Hotspots" closeLabel="Close hotspots" onClose={onClose}>
      {hotspots.length === 0 ? (
        <p>No hotspots. None of these files changed in the commits read.</p>
      ) : (
        <>
          <p className="text-note text-moss">
            Long files that change often. Maintenance problems tend to collect there.
          </p>
          <ol className="-mx-3 mt-3 space-y-0.5">
            {hotspots.map(({ path, hotspot, lines, changes }, i) => (
              <li key={path}>
                <button
                  type="button"
                  aria-current={path === selectedPath || undefined}
                  onClick={() => onPick(path)}
                  className="group flex w-full cursor-pointer items-center gap-3 rounded-sign px-3 pt-2 pb-1.5 text-left leading-snug tabular-nums hover:bg-mist focus-visible:-outline-offset-3 aria-[current]:bg-mist"
                >
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-mist pt-0.5 text-note font-bold group-hover:bg-paper group-aria-[current]:bg-pin group-aria-[current]:text-paper">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-mono font-semibold">{fileName(path)}</span>
                    <span className="block truncate font-mono text-note text-moss">
                      {folderOf(path) || 'top level'}
                    </span>
                    <span className="flex gap-3 text-note text-moss">
                      <span>{formatCount(lines, 'line')}</span>
                      <span>{formatCount(changes, 'change')}</span>
                    </span>
                  </span>
                  <span className="text-lead font-extrabold">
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
