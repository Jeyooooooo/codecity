/** Precomputed cities in public/showcase. They open without the backend. */
import type { Analysis, ShowcaseEntry } from '../types/analysis'
import type { RepoRef } from './repoRef'

async function fetchShowcaseJson<T>(file: string): Promise<T> {
  const response = await fetch(`/showcase/${file}`)
  // For a missing file, the server can answer with the app's HTML page instead of a 404.
  const isJson = response.headers.get('content-type')?.includes('json')
  if (!response.ok || !isJson) throw new Error(`There is no showcase file named ${file}.`)
  return response.json() as Promise<T>
}

let index: Promise<ShowcaseEntry[]> | undefined

export function loadShowcaseIndex(): Promise<ShowcaseEntry[]> {
  index ??= fetchShowcaseJson<ShowcaseEntry[]>('index.json').catch((error: unknown) => {
    index = undefined // allow another try
    throw error
  })
  return index
}

export const loadShowcase = (file: string) => fetchShowcaseJson<Analysis>(file)

/** The precomputed analysis of a repo, or null if it isn't in the showcase. */
export async function findShowcase({ owner, name }: RepoRef): Promise<Analysis | null> {
  const repo = `${owner}/${name}`.toLowerCase()
  try {
    const entry = (await loadShowcaseIndex()).find((item) => item.repo.toLowerCase() === repo)
    return entry ? await loadShowcase(entry.file) : null
  } catch {
    return null // the backend can still analyze it
  }
}
