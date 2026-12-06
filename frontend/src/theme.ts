/** Design tokens shared by Tailwind (tailwind.config.ts) and the 3D scene. */

export const colors = {
  sea: '#95CCD3', // page and water
  shallows: '#C3E6E4', // water near the shore
  sand: '#EBDDB4', // beaches, also the one the showcase lies on
  meadow: '#CDE0AE', // the land behind that beach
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

/** Water between the open sea and the shallows, deepest first. */
export const depths = ['#9FD1D7', '#A9D7DA', '#B4DDDE'] as const

export const boats = {
  sailboat: { hull: '#8A4B3A', deck: '#E9D3A4', sail: '#FDFEFC', jib: '#E2894A' },
  fishing: { hull: '#2F6A88', deck: '#D9CBA8', cabin: '#FDFEFC', roof: '#C4513F' },
  ferry: { hull: '#0B5D48', deck: '#FDFEFC', funnel: '#F3C969' },
  motorboat: { hull: '#FDFEFC', deck: '#C98F5E', seats: '#2F6A88' },
  ship: { hull: '#3C4E5A', deck: '#7A3E35', bridge: '#FDFEFC' },
  /** The boxes on the container ship */
  containers: ['#C4513F', '#2F6A88', '#E2894A', '#5B9BA8', '#7FA39B', '#F3C969', '#A8473A'],
  crates: ['#E2894A', '#F3C969'],
  glass: '#24474B',
  metal: '#3B4644',
  wake: '#FDFEFC',
} as const

export const whale = { body: '#3E5868', fin: '#34505F', spout: '#FDFEFC' } as const

export const airplanes = {
  airliner: { body: '#FDFEFC', wing: '#E4EDEC', trim: '#E2894A' },
  jet: { body: '#34618C', wing: '#DCE6EA', trim: '#F3C969' },
  freighter: { body: '#7FA39B', wing: '#A9C2BA', trim: '#F3E3B5' },
  biplane: { body: '#C4483A', wing: '#F7E3B5', trim: '#FDFEFC' },
  seaplane: { body: '#F3C148', wing: '#FDFEFC', trim: '#2F6A88' },
  glass: '#24474B',
  metal: '#3B4644',
} as const

/** Lights that go on when it gets dark */
export const lights = {
  window: '#FFD08A',
  street: '#F5CE86', // along the borders of the neighborhoods
  left: '#FF4A4A', // on the wings of airplanes
  right: '#4DFF9A',
  tail: '#FFFFFF',
  mast: '#FFF3D6', // on boats
  sail: '#5C4426', // a sail with a lamp next to it
} as const

export const bird = { body: '#FDFEFC', wing: '#FDFEFC', tip: '#3F5653' } as const

/** Ground colors, from the shore up. Deeper folders stand higher and are lighter. */
export const land = {
  sand: colors.sand,
  grass: ['#8FBC7C', '#A6CA8B', '#BBD69C', '#CDE0AE'],
  earth: '#7D9B68', // the sides of raised neighborhoods
  trees: ['#5C9E5F', '#6DAE62', '#4B8D60', '#88BC5E'],
  trunk: '#7A5B43',
  /** Used while a metric colors the buildings, so the land doesn't compete with the data. */
  quiet: '#EEF2EC',
} as const
