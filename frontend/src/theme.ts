/** Design tokens shared by Tailwind (tailwind.config.ts) and the 3D scene. */

export const colors = {
  sea: '#A8D5D8', // page and water
  shallows: '#C3E6E4', // water near the shore
  ink: '#12332F', // text
  moss: '#34544E', // secondary text
  paper: '#FDFEFC', // panels
  mist: '#E1EFEB', // chosen and hovered rows, quiet controls
  sign: '#0B5D48', // road signs
  pin: '#D1185C', // the only accent: selection, focus, main button
} as const

export const fonts = {
  sans: 'Overpass, sans-serif',
  mono: '"Overpass Mono", monospace', // file paths and code only
} as const

export const fontSizes = {
  note: '0.875rem',
  body: '1rem',
  lead: '1.1875rem',
  title: '1.625rem',
  display: '2.75rem',
  hero: '4.5rem',
} as const

export const radii = {
  DEFAULT: '0.625rem',
  sign: '1rem',
  panel: '1.5rem',
  full: '999px',
} as const

/** Ground colors, from the shore up. Deeper folders stand higher and are lighter. */
export const land = {
  sand: '#EBDDB4',
  grass: ['#8FBC7C', '#A6CA8B', '#BBD69C', '#CDE0AE'],
  earth: '#7D9B68', // the sides of raised neighborhoods
  trees: ['#5C9E5F', '#6DAE62', '#4B8D60', '#88BC5E'],
  trunk: '#7A5B43',
  /** Used while a metric colors the buildings, so the land doesn't compete with the data. */
  quiet: '#EEF2EC',
} as const
