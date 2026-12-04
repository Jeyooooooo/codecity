/** The analysis JSON returned by the backend and stored in public/showcase. */

export interface LanguageStat {
  language: string
  lines: number
  files: number
}

export interface Summary {
  files: number
  lines: number
  commitsAnalyzed: number
  languages: LanguageStat[] // most lines first
  historyTruncated: boolean
}

export interface TimelineWeek {
  week: string // ISO week, such as "2026-W01"; weeks without commits are left out
  commits: number
}

export interface FileNode {
  name: string
  path: string
  type: 'file'
  language: string
  lines: number
  changes: number
  lastModified: string // YYYY-MM-DD
  contributors: number
  hotspot: number // 0 to 1
  description?: string // what the file says about itself
  // The main names in the code, only when there is no description
  defines?: string[]
  uses?: string[]
}

export interface DirNode {
  name: string
  path: string
  type: 'dir'
  children: TreeNode[]
}

export type TreeNode = DirNode | FileNode

export interface Hotspot {
  path: string
  hotspot: number
  lines: number
  changes: number
}

export interface Analysis {
  repo: string
  commit: string
  analyzedAt: string
  summary: Summary
  timeline: TimelineWeek[]
  tree: DirNode
  hotspots: Hotspot[]
}

/** One entry of public/showcase/index.json. */
export interface ShowcaseEntry {
  repo: string
  file: string
  commit: string
  files: number
  lines: number
  thumbnail?: string // image file in the same folder
}
