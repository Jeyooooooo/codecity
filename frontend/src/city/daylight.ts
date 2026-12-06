/** How the light changes during a day, and the light that's in the scene right now. */
import { Color, MathUtils, Vector3, type IUniform, type WebGLProgramParametersWithUniforms } from 'three'
import { colors } from '../theme'

export const NOON = 12

const SUN = { up: 5.5, down: 18.5 } // the moon takes over for the rest of the day

// At noon, sun and sky add up to neutral white on a flat roof. Roofs then show their exact color,
// which is what makes them match the legend.
const NOON_LIGHT = [colors.sea, '#FFF6EA', 0.66, '#EBF4FF', 0.552, 0] as const

/**
 * The sun (or moon) shines from one side and makes the shadows. The sky lights everything evenly.
 * `windows` is the share of windows with a light on. While sun and moon change places, both are dark.
 */
const MOMENTS: [
  hour: number,
  sea: string,
  sun: string,
  sunStrength: number,
  sky: string,
  skyStrength: number,
  windows: number,
][] = [
  [0, '#16334F', '#B9CDF5', 0.27, '#8AA2DA', 0.3, 0.6],
  [4, '#16334F', '#B9CDF5', 0.27, '#8AA2DA', 0.3, 0.35],
  [4.9, '#41597F', '#B9CDF5', 0.12, '#A3ACDC', 0.4, 0.5],
  [SUN.up, '#8E8BAD', '#FF9E66', 0, '#CDBEDD', 0.56, 0.4],
  [6.2, '#DDB2A5', '#FFAA78', 0.8, '#EAD5DC', 0.66, 0.1],
  [7.3, '#CDC8BB', '#FFD09E', 0.82, '#F0E9EA', 0.62, 0],
  [9, '#9FCBCF', '#FFEBD2', 0.72, '#EBF2FC', 0.552, 0],
  [10.5, ...NOON_LIGHT],
  [13.5, ...NOON_LIGHT],
  [15.8, '#A6C9C3', '#FFE6C4', 0.74, '#F0EEF2', 0.56, 0],
  [17.2, '#DABD9A', '#FFC688', 0.86, '#F0DCD2', 0.6, 0.05],
  [18, '#D0937F', '#FF8F58', 0.72, '#E6C3C6', 0.58, 0.3],
  [SUN.down, '#A4738B', '#B9CDF5', 0, '#CBABCB', 0.5, 0.6],
  [19.4, '#575F90', '#B9CDF5', 0.12, '#9A9ED6', 0.4, 0.9],
  [20.6, '#1F3C5B', '#B9CDF5', 0.24, '#8AA2DA', 0.31, 1],
  [22, '#16334F', '#B9CDF5', 0.27, '#8AA2DA', 0.3, 0.9],
  [24, '#16334F', '#B9CDF5', 0.27, '#8AA2DA', 0.3, 0.6],
]

const PARTS_OF_DAY: [until: number, name: string][] = [
  [4.5, 'Night'],
  [5.7, 'Dawn'],
  [7.2, 'Sunrise'],
  [11, 'Morning'],
  [13.5, 'Noon'],
  [16.6, 'Afternoon'],
  [18.5, 'Sunset'],
  [20.3, 'Dusk'],
  [24, 'Night'],
]

export const partOfDay = (hour: number) =>
  (PARTS_OF_DAY.find(([until]) => hour < until) ?? PARTS_OF_DAY[PARTS_OF_DAY.length - 1])[1]

export interface Light {
  sea: Color
  sun: Color
  sunStrength: number
  sky: Color
  skyStrength: number
  /** To the sun or the moon */
  direction: Vector3
  windows: number
}

/** At noon, the sun is high at the front left. It rises at the front right and sets at the back left. */
const HIGHEST = new Vector3(-0.62, 1.15, 0.5).normalize()
const RISING = new Vector3(0.5, 0, 0.62).normalize()
const LOWEST = 0.3 // Even at sunrise, shadows aren't much longer than three times the building.

function directionAt(hour: number): Vector3 {
  const isDay = hour >= SUN.up && hour < SUN.down
  const way = isDay
    ? (hour - SUN.up) / (SUN.down - SUN.up)
    : ((hour - SUN.down + 24) % 24) / (24 - SUN.down + SUN.up)
  const direction = RISING.clone()
    .multiplyScalar(Math.cos(way * Math.PI))
    .addScaledVector(HIGHEST, Math.sin(way * Math.PI))
  direction.y = Math.max(direction.y, LOWEST)
  return direction.normalize()
}

const moments = MOMENTS.map(([hour, sea, sun, sunStrength, sky, skyStrength, windows]) => ({
  hour,
  sea: new Color(sea),
  sun: new Color(sun),
  sunStrength,
  sky: new Color(sky),
  skyStrength,
  windows,
}))

export function lightAt(hour: number): Light {
  const next = Math.max(1, moments.findIndex((moment) => moment.hour > hour))
  const [a, b] = [moments[next - 1], moments[next]]
  const t = MathUtils.smoothstep(hour, a.hour, b.hour)
  return { ...blend(a, b, t), direction: directionAt(hour) }
}

const blend = (a: Omit<Light, 'direction'>, b: Omit<Light, 'direction'>, t: number) => ({
  sea: a.sea.clone().lerp(b.sea, t),
  sun: a.sun.clone().lerp(b.sun, t),
  sunStrength: MathUtils.lerp(a.sunStrength, b.sunStrength, t),
  sky: a.sky.clone().lerp(b.sky, t),
  skyStrength: MathUtils.lerp(a.skyStrength, b.skyStrength, t),
  windows: MathUtils.lerp(a.windows, b.windows, t),
})

/** The color of a white, flat surface */
const onGround = ({ sun, sunStrength, sky, skyStrength, direction }: Light) =>
  sky
    .clone()
    .multiplyScalar(skyStrength)
    .add(sun.clone().multiplyScalar(sunStrength * direction.y))

/** How the open sea gets its color: a share of its own, and the rest from the sky */
function onSea(light: Light) {
  const share = onGround(light)
  share.r = Math.min(share.r, light.sea.r / daySea.r)
  share.g = Math.min(share.g, light.sea.g / daySea.g)
  share.b = Math.min(share.b, light.sea.b / daySea.b)
  return { share, reflection: light.sea.clone().sub(daySea.clone().multiply(share)) }
}

const brightness = ({ r, g, b }: Color) => 0.2126 * r + 0.7152 * g + 0.0722 * b

const daySea = new Color(colors.sea)
const noonLight = lightAt(NOON)

/**
 * The light in the scene. There's only one scene at a time, so everything in it can read this.
 * SunAndSky.tsx updates it before anything else in a frame.
 */
export const daylight = {
  ...noonLight,
  /** Things without shading get their color multiplied by this. */
  onGround: new Color(1, 1, 1),
  /** The sea reflects the sky. Its color is multiplied by the first one, and then the second is added. */
  onSea: new Color(1, 1, 1),
  reflection: { value: new Color(0, 0, 0) } as IUniform<Color>,
  /** How dark shadows are, compared to noon */
  shadow: 1,
  night: { value: 0 } as IUniform<number>,
  litWindows: { value: 0 } as IUniform<number>,
}

/** `neutral` goes from 0, the light of this hour, to 1, the light of noon. */
export function updateDaylight(hour: number, neutral: number) {
  const now = lightAt(hour)
  const light: Light = {
    ...blend(now, noonLight, neutral),
    direction: now.direction.lerp(noonLight.direction, neutral).normalize(),
  }
  const ground = onGround(light)
  Object.assign(daylight, light)
  daylight.onGround.copy(ground)
  const { share, reflection } = onSea(light)
  daylight.onSea.copy(share)
  daylight.reflection.value.copy(reflection)
  const direct = light.sunStrength * light.direction.y
  daylight.shadow = Math.min(1, (direct / brightness(ground)) * 1.85)
  daylight.night.value = 1 - MathUtils.smoothstep(brightness(ground), 0.32, 0.5)
  daylight.litWindows.value = light.windows
}

/** Lets parts of a model shine at night. Its geometry needs a `glow` color for each corner. */
export function shineAtNight(shader: WebGLProgramParametersWithUniforms) {
  shader.uniforms.night = daylight.night
  shader.vertexShader =
    'attribute vec3 glow;\nvarying vec3 vGlow;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;')
  shader.fragmentShader =
    'uniform float night;\nvarying vec3 vGlow;\n' +
    shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      'outgoingLight += vGlow * night;\n#include <opaque_fragment>',
    )
}

/** CSS variables for the parts of the home page that lie next to the scene */
export function pageColorsAt(hour: number): Record<string, string> {
  const light = lightAt(hour)
  // Never as dark as the scene, so that text on the beach stays easy to read
  const ground = onGround(light).lerp(new Color(1, 1, 1), 0.4)
  const under = (color: string) => `#${new Color(color).multiply(ground).getHexString()}`
  const { share, reflection } = onSea(light)
  return {
    '--sand': under(colors.sand),
    '--meadow': under(colors.meadow),
    '--shallows': `#${new Color(colors.shallows).multiply(share).add(reflection).getHexString()}`,
    '--foam': under(colors.paper),
    // Large text has enough contrast with the sea on both sides of this number.
    '--on-sea': brightness(light.sea) < 0.23 ? colors.paper : colors.ink,
  }
}

/** The sea during a whole day, from left to right */
export const DAY_RAMP = `linear-gradient(to right, ${MOMENTS.map(
  ([hour, sea]) => `${sea} ${((hour / 24) * 100).toFixed(1)}%`,
).join(', ')})`
