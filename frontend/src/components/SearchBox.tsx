import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { parseRepo, type RepoRef } from '../api/repoRef'
import { fileName, folderOf, formatNumber } from '../format'
import { searchFiles } from '../searchFiles'

const MAX_RESULTS = 8

interface SearchBoxProps {
  paths: string[]
  onPickFile: (index: number) => void
  onOpenRepo: (repo: RepoRef) => void
}

/**
 * Finds files in the city, or opens another repository. It follows the standard combobox pattern:
 * focus stays in the text field while the arrow keys move through the results.
 */
export function SearchBox({ paths, onPickFile, onOpenRepo }: SearchBoxProps) {
  const id = useId()
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)

  const matches = useMemo(() => searchFiles(paths, query), [paths, query])
  const shown = matches.slice(0, MAX_RESULTS)
  // "src/app" looks like a repository too, so only offer one when no file matches.
  const repo = matches.length === 0 ? parseRepo(query) : null
  const optionCount = repo ? 1 : shown.length
  const expanded = open && query.trim() !== ''

  const pick = (index: number) => {
    if (repo) onOpenRepo(repo)
    else if (shown[index] !== undefined) onPickFile(shown[index])
    else return
    setOpen(false)
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setOpen(true)
      const step = event.key === 'ArrowDown' ? 1 : -1
      if (optionCount > 0) setActive((active + step + optionCount) % optionCount)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (expanded) pick(active)
      else setOpen(true)
    } else if (event.key === 'Escape' && expanded) {
      event.stopPropagation() // close the results, but keep the selected building
      setOpen(false)
    }
  }

  return (
    <div
      className="relative min-w-0 flex-1 lg:w-88 lg:flex-none"
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setOpen(false)}
    >
      <input
        type="text"
        role="combobox"
        aria-label="Search files, or enter another repository"
        aria-expanded={expanded}
        aria-controls={`${id}-results`}
        aria-autocomplete="list"
        aria-activedescendant={expanded && optionCount > 0 ? `${id}-${active}` : undefined}
        placeholder="Search owner/repo or file"
        autoComplete="off"
        spellCheck={false}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value)
          setActive(0)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={handleKeyDown}
        className="h-full w-full bg-transparent px-3 py-2 placeholder:text-survey focus-visible:-outline-offset-2"
      />
      <div
        hidden={!expanded}
        className="absolute inset-x-0 top-full z-10 mt-2 rounded border border-survey bg-plan-deep max-lg:fixed max-lg:inset-x-2 max-lg:top-14 max-lg:mt-0"
      >
        <ul id={`${id}-results`} role="listbox" aria-label="Search results">
          {repo ? (
            <Option id={`${id}-0`} active onPick={() => pick(0)}>
              Build the city for{' '}
              <span className="font-semibold wrap-anywhere">
                {repo.owner}/{repo.name}
              </span>
            </Option>
          ) : (
            shown.map((index, i) => (
              <Option
                key={paths[index]}
                id={`${id}-${i}`}
                active={i === active}
                onPick={() => pick(i)}
                onPointAt={() => setActive(i)}
              >
                <span className="block truncate font-mono">{fileName(paths[index])}</span>
                <span className="block truncate font-mono text-note text-survey">
                  {folderOf(paths[index]) || 'top level'}
                </span>
              </Option>
            ))
          )}
        </ul>
        <p role="status" className="px-3 py-2 text-note text-survey empty:hidden">
          {expanded && resultNote(query.trim(), matches.length)}
        </p>
      </div>
    </div>
  )
}

function resultNote(query: string, count: number): string {
  if (count === 0) return `No file matches '${query}'. Try part of the file name.`
  if (count > MAX_RESULTS) {
    return `Showing ${MAX_RESULTS} of ${formatNumber(count)} matches. Type more to narrow them down.`
  }
  return `${count} ${count === 1 ? 'match' : 'matches'}`
}

interface OptionProps {
  id: string
  active: boolean
  onPick: () => void
  onPointAt?: () => void
  children: React.ReactNode
}

function Option({ id, active, onPick, onPointAt, children }: OptionProps) {
  return (
    <li
      id={id}
      role="option"
      aria-selected={active}
      onPointerDown={(event) => event.preventDefault()} // keep focus in the text field
      onPointerMove={onPointAt}
      onClick={onPick}
      className="cursor-pointer border-l-2 border-transparent px-3 py-1.5 aria-selected:border-flag aria-selected:bg-plan"
    >
      {children}
    </li>
  )
}
