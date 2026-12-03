import type { Analysis, ShowcaseEntry } from '../types/analysis'

async function fetchShowcaseJson<T>(file: string): Promise<T> {
  const response = await fetch(`/showcase/${file}`)
  // For a missing file, the dev server answers with the app's HTML page instead of a 404.
  const isJson = response.headers.get('content-type')?.includes('json')
  if (!response.ok || !isJson) throw new Error(`There is no showcase file named ${file}.`)
  return response.json() as Promise<T>
}

export const loadShowcaseIndex = () => fetchShowcaseJson<ShowcaseEntry[]>('index.json')

export function loadShowcase(file: string): Promise<Analysis> {
  // The name comes from the page URL, so only allow plain file names in the showcase folder.
  if (!/^[\w-][\w.-]*\.json$/.test(file)) {
    return Promise.reject(new Error(`"${file}" isn't a showcase file name.`))
  }
  return fetchShowcaseJson<Analysis>(file)
}
