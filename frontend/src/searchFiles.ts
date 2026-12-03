import { fileName } from './format'

/**
 * Find the paths that contain the query, best matches first: names that start with it, then names
 * that contain it, then folders that do. Returns indexes into `paths`.
 */
export function searchFiles(paths: string[], query: string): number[] {
  const wanted = query.trim().toLowerCase()
  if (!wanted) return []
  return paths
    .map((path, index) => ({ index, path, rank: rankMatch(path.toLowerCase(), wanted) }))
    .filter(({ rank }) => rank > 0)
    .sort((a, b) => a.rank - b.rank || a.path.length - b.path.length || (a.path < b.path ? -1 : 1))
    .map(({ index }) => index)
}

function rankMatch(path: string, wanted: string): number {
  const name = fileName(path)
  if (name.startsWith(wanted)) return 1
  if (name.includes(wanted)) return 2
  return path.includes(wanted) ? 3 : 0
}
