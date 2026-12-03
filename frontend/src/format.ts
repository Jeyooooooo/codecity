export const formatNumber = (value: number) => value.toLocaleString('en')

/** "1 line", "2,500 lines" */
export const formatCount = (value: number, noun: string) =>
  `${formatNumber(value)} ${noun}${value === 1 ? '' : 's'}`

/** "Jun 2, 2025". Dates in the data are in UTC, so they're shown in UTC too. */
export const formatDate = (date: string | Date) =>
  new Date(date).toLocaleDateString('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })

export const fileName = (path: string) => path.slice(path.lastIndexOf('/') + 1)

/** The folder part of a path with its final slash, or "" for files at the top level. */
export const folderOf = (path: string) => path.slice(0, path.lastIndexOf('/') + 1)
