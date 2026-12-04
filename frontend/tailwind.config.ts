import type { Config } from 'tailwindcss'
import { colors, fonts, fontSizes, radii, train } from './src/theme'

// These replace Tailwind's defaults instead of extending them, so its stock blues, rounded
// corners, and shadows aren't available by accident.
export default {
  content: [],
  theme: {
    colors: { transparent: 'transparent', current: 'currentColor', ...colors, train: train.body },
    fontFamily: fonts,
    fontSize: fontSizes,
    borderRadius: radii,
    boxShadow: {},
  },
} satisfies Config
