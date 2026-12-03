import { useState } from 'react'

const KEY = 'removed-showcase-cities'

/**
 * Showcase cities that this visitor removed. The showcase files are the same for everyone, so the
 * choice is kept in the visitor's own browser.
 */
export function useRemovedCities() {
  const [removed, setRemoved] = useState(read)
  const change = (repos: string[]) => {
    setRemoved(repos)
    try {
      localStorage.setItem(KEY, JSON.stringify(repos))
    } catch {
      // Storage can be turned off. The choice then lasts until the page is reloaded.
    }
  }
  return {
    removed,
    remove: (repo: string) => change([...removed, repo]),
    putBack: (repo: string) => change(removed.filter((item) => item !== repo)),
  }
}

function read(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter((item) => typeof item === 'string') : []
  } catch {
    return []
  }
}
