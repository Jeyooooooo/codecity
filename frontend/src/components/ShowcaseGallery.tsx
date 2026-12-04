import { useEffect, useRef, type CSSProperties } from 'react'
import { formatNumber } from '../format'
import { whenSeen } from '../motion'
import type { ShowcaseEntry } from '../types/analysis'
import { useRemovedCities } from '../useRemovedCities'
import { PageLink } from './PageLink'

/** A ferry ticket to each city. Visitors can remove the ones they don't want to see. */
export function ShowcaseGallery({ entries }: { entries: ShowcaseEntry[] }) {
  const { removed, remove, putBack } = useRemovedCities()
  const shown = entries.filter(({ repo }) => !removed.includes(repo))
  const hidden = entries.filter(({ repo }) => removed.includes(repo))

  // The pressed button disappears, so continue at the one that undoes it.
  const section = useRef<HTMLDivElement>(null!)
  const changed = useRef<string | null>(null)
  useEffect(() => {
    if (!changed.current) return
    const controls = [...section.current.querySelectorAll<HTMLElement>('[data-repo]')]
    controls.find((control) => control.dataset.repo === changed.current)?.focus()
    changed.current = null
  }, [removed])

  return (
    <div ref={section}>
      {shown.length > 0 ? (
        <ul className="grid gap-8 max-xl:max-w-3xl xl:grid-cols-2 max-sm:gap-6">
          {shown.map((entry, i) => (
            <li key={entry.repo} {...whenSeen} style={{ '--order': i % 2 } as CSSProperties}>
              <Ticket
                entry={entry}
                onRemove={() => {
                  changed.current = entry.repo
                  remove(entry.repo)
                }}
              />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-lead font-semibold">You removed every city from the showcase.</p>
      )}
      {hidden.length > 0 && (
        <div className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="pt-0.5">Removed in this browser:</p>
          {hidden.map(({ repo }) => (
            <button
              key={repo}
              type="button"
              data-repo={repo}
              onClick={() => {
                changed.current = repo
                putBack(repo)
              }}
              className="pressable max-w-full cursor-pointer rounded-full border-2 border-ink px-4 pt-1.5 pb-1 text-left leading-tight font-semibold wrap-anywhere hover:bg-ink hover:text-paper"
            >
              Put back {repo}
            </button>
          ))}
        </div>
      )}
      <p role="status" className="sr-only">
        {hidden.length > 0 && `${hidden.length} of ${entries.length} cities removed`}
      </p>
    </div>
  )
}

function Ticket({ entry, onRemove }: { entry: ShowcaseEntry; onRemove: () => void }) {
  const { repo, files, lines, thumbnail } = entry
  const [owner, name] = repo.split('/')
  return (
    <div className="group flex h-full drop-in max-sm:flex-col">
      <PageLink
        to={`/city/${repo}`}
        tabIndex={-1} // the stub has the same link
        aria-hidden
        className="ticket-picture block min-w-0 flex-1 overflow-hidden bg-sea max-sm:aspect-3/2 max-sm:flex-none"
      >
        {thumbnail && (
          <img
            src={`/showcase/${thumbnail}`}
            alt=""
            width={1170}
            height={780}
            loading="lazy"
            className="block size-full object-cover transition-transform duration-300 ease-out group-hover:scale-105 motion-reduce:transition-none"
          />
        )}
      </PageLink>
      <div className="ticket-stub flex w-60 shrink-0 flex-col bg-sign px-6 pt-6 pb-5 text-paper max-sm:w-full">
        <h3 className="leading-tight wrap-anywhere">
          <span className="block text-note font-semibold">
            {owner}
            <span className="sr-only">/</span>
          </span>
          <span className="block text-title leading-[1.1] font-extrabold">{name}</span>
        </h3>
        <dl className="mt-4 mb-6 flex gap-6 tabular-nums">
          <Fact label="Files" value={files} />
          <Fact label="Lines" value={lines} />
        </dl>
        <div className="mt-auto flex items-center justify-between gap-3">
          <PageLink
            to={`/city/${repo}`}
            data-repo={repo}
            className="pressable rounded-full bg-paper px-4 pt-2.5 pb-2 leading-tight font-bold text-ink hover:bg-mist"
          >
            Open city<span className="sr-only"> of {repo}</span>
          </PageLink>
          <button
            type="button"
            onClick={onRemove}
            className="cursor-pointer rounded px-1 pt-1 font-semibold underline decoration-2 underline-offset-4 hover:no-underline"
          >
            Remove<span className="sr-only"> {repo} from the showcase</span>
          </button>
        </div>
      </div>
    </div>
  )
}

const Fact = ({ label, value }: { label: string; value: number }) => (
  <div className="flex flex-col-reverse leading-tight">
    <dt className="text-note">{label}</dt>
    <dd className="text-lead font-bold">{formatNumber(value)}</dd>
  </div>
)
