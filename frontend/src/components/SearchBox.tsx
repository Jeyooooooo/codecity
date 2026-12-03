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
      className="relative min-w-0 flex-1"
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
        placeholder="File or owner/repo"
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
        className="w-full rounded-full bg-paper px-4 pt-2.5 pb-2 leading-tight placeholder:text-moss"
      />
      <div
        hidden={!expanded}
        className="absolute top-full left-0 z-10 mt-2 w-96 rounded-panel bg-paper p-2 max-lg:fixed max-lg:inset-x-3 max-lg:top-16 max-lg:mt-0 max-lg:w-auto"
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
                <span className="block truncate font-mono font-semibold">{fileName(paths[index])}</span>
                <span className="block truncate font-mono text-note text-moss">
                  {folderOf(paths[index]) || 'top level'}
                </span>
              </Option>
            ))
          )}
        </ul>
        <p role="status" className="px-3 pt-2 pb-1 text-note text-moss empty:hidden">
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
      className="cursor-pointer rounded-sign px-3 pt-2 pb-1.5 leading-snug aria-selected:bg-mist"
    >
      {children}
    </li>
  )
}
