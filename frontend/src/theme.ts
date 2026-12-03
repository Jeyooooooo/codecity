/** Design tokens shared by Tailwind (tailwind.config.ts) and the 3D scene. */

export const colors = {
  plan: '#1E3A5C', // blueprint blue: page and ground
  'plan-deep': '#142A45', // panels over the scene
  survey: '#8FB3D9', // grid lines, panel rules, secondary text
  model: '#ECEEF0', // default buildings, primary text
  plinth: '#B4BAC1', // folder platforms
  flag: '#F2C230', // the only accent: selection, focus, active layer
} as const

export const fonts = {
  sans: 'Archivo, sans-serif',
  mono: '"JetBrains Mono", monospace', // file paths and code only
} as const

export const fontSizes = {
  note: '0.8125rem',
  body: '0.9375rem',
  lead: '1.125rem',
  title: '1.5rem',
  display: '2.25rem',
  hero: '3.5rem',
} as const
