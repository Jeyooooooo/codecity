import type { FileNode } from '../types/analysis'

/** What a file is for. It decides what kind of building the file gets. */
export type Kind = 'code' | 'tests' | 'docs' | 'data'

export interface KindStyle {
  label: string
  building: string
  walls: string[] // each building gets one of these
  roofs: string[]
  glass: string
}

export const KINDS: Record<Kind, KindStyle> = {
  code: {
    label: 'Code',
    building: 'towers',
    walls: ['#3F8296', '#2F6A88', '#5B9BA8', '#587FAE', '#39757F'],
    roofs: ['#DDE9E6', '#C6DBDC'],
    glass: '#CDEBEC',
  },
  tests: {
    label: 'Tests',
    building: 'workshops',
    walls: ['#B85F46', '#C87455', '#A54F42', '#CE8562'],
    roofs: ['#7E4238', '#93503F'],
    glass: '#F6E3C6',
  },
  docs: {
    label: 'Docs',
    building: 'houses',
    walls: ['#F8E8BF', '#F4D88F', '#FCF3DD', '#F0CC86'],
    roofs: ['#C4513F', '#3F6F78', '#A8473A', '#D9873E'],
    glass: '#6C6257',
  },
  data: {
    label: 'Config and data',
    building: 'tanks',
    walls: ['#B9ACD8', '#A597CB', '#CBC1E3', '#9E9BCB'],
    roofs: ['#E3DDF1', '#D4CCE8'],
    glass: '#8479AE',
  },
}

export const KIND_IDS = Object.keys(KINDS) as Kind[]

const TEST_PATH = /(^|\/)(tests?|__tests__|specs?|testing|e2e)\//i
const TEST_NAME = /^(test_|conftest\.)|[._-](test|tests|spec)\.[a-z]+$/i
const DOC_LANGUAGES = new Set(['Markdown', 'MDX', 'reStructuredText', 'AsciiDoc', 'TeX', 'Text'])
const DATA_LANGUAGES = new Set(['JSON', 'YAML', 'TOML', 'INI', 'XML', 'SVG', 'CSV', 'Other'])
const DOC_NAME = /^(licen[sc]e|copying|readme|changelog|authors|contributing|notice)/i

export function kindOf({ path, name, language }: FileNode): Kind {
  if (DOC_LANGUAGES.has(language) || DOC_NAME.test(name)) return 'docs'
  if (DATA_LANGUAGES.has(language)) return 'data'
  return TEST_PATH.test(path) || TEST_NAME.test(name) ? 'tests' : 'code'
}
