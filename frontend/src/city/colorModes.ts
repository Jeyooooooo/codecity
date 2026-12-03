import { scaleLinear, scaleSqrt } from 'd3-scale'
import { interpolateCividis } from 'd3-scale-chromatic'
import type { Analysis, FileNode, Summary } from '../types/analysis'
import { KIND_IDS, kindOf, type Kind } from './kinds'

export const LAYERS = [
  { id: 'purpose', label: 'Purpose' },
  { id: 'changes', label: 'Changes' },
  { id: 'hotspots', label: 'Hotspots' },
  { id: 'age', label: 'Age' },
  { id: 'language', label: 'Language' },
  { id: 'contributors', label: 'Contributors' },
] as const

export type LayerId = (typeof LAYERS)[number]['id']

export interface Legend {
  description: string
  /** Continuous layers: a color ramp with values marked along it (position 0 to 1). */
  ramp?: { colors: string[]; ticks: { position: number; label: string }[] }
  /** The default layer: the kinds of buildings in this city. */
  kinds?: { kind: Kind; files: number }[]
  /** The language layer: one swatch per color. */
  swatches?: { label: string; color: string }[]
}

export interface Layer {
  /** Null for the default layer, where every building shows its own materials. */
  colorOf: ((file: FileNode) => string) | null
  legend: Legend
}

/**
 * Muted versions of the colors planners use on zoning maps. The exact shades were chosen so that
 * every pair stays distinguishable with red-green color blindness, and so that none looks like
 * the pale land or the pink used for selection.
 */
const ZONING_COLORS = [
  '#4FA9EB', // institutional blue
  '#E18D20', // mixed-use orange
  '#577B1B', // open-space green
  '#94001E', // commercial red
  '#F7EABD', // residential pale yellow
  '#41235B', // industrial purple
  '#C082A5', // lodging pink
  '#04585D', // civic teal
]
const OTHER_COLOR = '#6B7178' // unzoned gray
const OTHER_LABEL = 'Other'

export function createLayer(id: LayerId, analysis: Analysis, files: FileNode[]): Layer {
  if (files.length === 0) {
    return { colorOf: null, legend: { description: 'This city has no files.' } }
  }
  switch (id) {
    case 'purpose':
      return purposeLayer(files)
    case 'changes':
      return countLayer(files, (file) => file.changes, changesDescription(analysis.summary))
    case 'contributors':
      return countLayer(
        files,
        (file) => file.contributors,
        analysis.summary.historyTruncated
          ? `People who changed each file ${recentCommits(analysis.summary)}.`
          : 'People who have changed each file.',
      )
    case 'hotspots':
      return hotspotLayer(files)
    case 'age':
      return ageLayer(files, analysis.summary.historyTruncated)
    case 'language':
      return languageLayer(analysis.summary)
  }
}

function purposeLayer(files: FileNode[]): Layer {
  const kinds = files.map(kindOf)
  return {
    colorOf: null,
    legend: {
      description: 'The building shows what a file is for.',
      kinds: KIND_IDS.map((kind) => ({
        kind,
        files: kinds.filter((other) => other === kind).length,
      })).filter((entry) => entry.files > 0),
    },
  }
}

const recentCommits = (summary: Summary) =>
  `in the latest ${summary.commitsAnalyzed.toLocaleString('en')} commits`

const changesDescription = (summary: Summary) =>
  summary.historyTruncated
    ? `Commits that changed each file ${recentCommits(summary)}.`
    : 'Commits that have changed each file.'

const RAMP_COLORS = Array.from({ length: 11 }, (_, step) => interpolateCividis(step / 10))

/**
 * A few files usually have far higher counts than the rest. The square-root scale keeps the
 * others apart instead of painting them all the same dark blue.
 */
function countLayer(
  files: FileNode[],
  valueOf: (file: FileNode) => number,
  description: string,
): Layer {
  const max = Math.max(1, ...files.map(valueOf))
  const position = scaleSqrt().domain([0, max])
  const middle = Math.round(max / 4) // sits near the center of a square-root scale
  const values = middle > 0 && middle < max ? [0, middle, max] : [0, max]
  return {
    colorOf: (file) => interpolateCividis(position(valueOf(file))),
    legend: {
      description,
      ramp: {
        colors: RAMP_COLORS,
        ticks: values.map((value) => ({
          position: position(value),
          label: value.toLocaleString('en'),
        })),
      },
    },
  }
}

function hotspotLayer(files: FileNode[]): Layer {
  const max = Math.max(0.01, ...files.map((file) => file.hotspot))
  const position = scaleSqrt().domain([0, max])
  return {
    colorOf: (file) => interpolateCividis(position(file.hotspot)),
    legend: {
      description: 'Long files that change often score highest, up to 1.',
      ramp: {
        colors: RAMP_COLORS,
        ticks: [0, max / 4, max].map((value) => ({
          position: position(value),
          label: value === 0 ? '0' : value.toFixed(2),
        })),
      },
    },
  }
}

/** Recent changes are bright, so bright means "active" in every layer. */
function ageLayer(files: FileNode[], historyTruncated: boolean): Layer {
  const times = files.map((file) => Date.parse(file.lastModified))
  const newest = Math.max(...times)
  const oldest = Math.min(...times)
  const position = scaleLinear().domain([Math.min(oldest, newest - 1), newest])
  const month = (time: number) =>
    new Date(time).toLocaleDateString('en', { month: 'short', year: 'numeric', timeZone: 'UTC' })
  return {
    colorOf: (file) => interpolateCividis(position(Date.parse(file.lastModified))),
    legend: {
      description: historyTruncated
        ? 'When each file last changed. The darkest may be older than shown.'
        : 'When each file last changed.',
      ramp: {
        colors: RAMP_COLORS,
        ticks: [
          { position: 0, label: month(oldest) },
          { position: 1, label: month(newest) },
        ],
      },
    },
  }
}

/** The named languages with their colors, then "Other" if there are more. */
export function languageSwatches(summary: Summary): { label: string; color: string }[] {
  const named = summary.languages
    .map((stat) => stat.language)
    .filter((language) => language !== OTHER_LABEL)
    .slice(0, ZONING_COLORS.length)
  const swatches = named.map((label, i) => ({ label, color: ZONING_COLORS[i] }))
  if (summary.languages.length > named.length) {
    swatches.push({ label: OTHER_LABEL, color: OTHER_COLOR })
  }
  return swatches
}

function languageLayer(summary: Summary): Layer {
  const swatches = languageSwatches(summary)
  const colorByLanguage = new Map(swatches.map(({ label, color }) => [label, color]))
  return {
    colorOf: (file) => colorByLanguage.get(file.language) ?? OTHER_COLOR,
    legend: { description: 'The main language of each file.', swatches },
  }
}
