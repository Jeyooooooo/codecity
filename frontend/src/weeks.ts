import type { TimelineWeek } from './types/analysis'

const WEEK_MS = 7 * 24 * 60 * 60 * 1000
const MAX_WEEKS = 1500 // a few commits with wrong dates would otherwise stretch the chart

export interface WeekOfCommits {
  start: number // the week's Monday, as a timestamp
  commits: number
}

/** The Monday that starts an ISO week such as "2026-W01". Week 1 is the week of January 4. */
export function weekStart(isoWeek: string): number {
  const [year, week] = isoWeek.split('-W').map(Number)
  const january4 = Date.UTC(year, 0, 4)
  const weekday = (new Date(january4).getUTCDay() + 6) % 7 // Monday is 0
  return january4 - weekday * (WEEK_MS / 7) + (week - 1) * WEEK_MS
}

/** The timeline as a continuous series, with the weeks that had no commits added. */
export function fillWeeks(timeline: TimelineWeek[]): WeekOfCommits[] {
  if (timeline.length === 0) return []
  const commits = new Map(timeline.map((week) => [weekStart(week.week), week.commits]))
  const last = Math.max(...commits.keys())
  const first = Math.max(Math.min(...commits.keys()), last - (MAX_WEEKS - 1) * WEEK_MS)
  const weeks: WeekOfCommits[] = []
  for (let start = first; start <= last; start += WEEK_MS) {
    weeks.push({ start, commits: commits.get(start) ?? 0 })
  }
  return weeks
}
