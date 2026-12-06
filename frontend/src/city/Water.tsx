import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  MeshBasicMaterial,
  type IUniform,
  type WebGLProgramParametersWithUniforms,
} from 'three'
import { colors, depths } from '../theme'
import { Boats } from './Boats'
import { coastAngle, coastDistance } from './coast'
import { daylight } from './daylight'
import { shoreline } from './Land'
import { Whales } from './Whales'
import type { CityLayout } from './layout'
import { createRandom } from './random'

type Point = [x: number, z: number]

interface WaterProps {
  layout: CityLayout
  time: IUniform<number>
}

/** The sea as on a chart: lighter where it's shallow, with drifting waves, boats, and whales. */
export function Water({ layout, time }: WaterProps) {
  const sea = useMemo(() => createSea(layout), [layout])
  const waves = useMemo(() => createWaves(layout), [layout])
  const seaMaterial = useMemo(() => createSeaMaterial(time), [time])
  const wavesMaterial = useMemo(() => createWavesMaterial(time), [time])
  useEffect(
    () => () => {
      sea.dispose()
      waves.dispose()
    },
    [sea, waves],
  )
  useFrame(() => {
    seaMaterial.color.copy(daylight.onSea)
    wavesMaterial.color.copy(daylight.onSea)
  })
  return (
    <>
      {/* Everything lies at the same height. It's painted in order, before the rest of the scene. */}
      <mesh geometry={sea} material={seaMaterial} renderOrder={-1} raycast={() => undefined} />
      <mesh geometry={waves} material={wavesMaterial} raycast={() => undefined} />
      <Boats layout={layout} time={time} />
      <Whales layout={layout} time={time} />
    </>
  )
}

// How far each depth reaches beyond the coast, as a share of the island's size, deepest first.
const DEPTH_REACH = [1.05, 0.58, 0.24]
const WAVES = 90

function createSea(layout: CityLayout): BufferGeometry {
  const { radius } = layout
  const builder = createBuilder()
  const line = new Color(colors.shallows)
  const lineWidth = 0.03 + radius * 0.0035

  DEPTH_REACH.forEach((reach, i) => {
    const edge = depthLine(layout, reach, i)
    const sway: Sway = [0.15 + radius * 0.018, i * 2]
    builder.disc(edge, new Color(depths[i]), sway)
    builder.stroke([...edge, edge[0]], lineWidth, line, sway)
  })
  builder.disc(shoreline(layout, 1.05, 2.2), line, [0.2 + radius * 0.005, 1])
  // Foam that washes up the beach. At its lowest, it's hidden behind the sand.
  const reach = 0.18 + radius * 0.0022
  builder.disc(shoreline(layout, 1.012, 0.8 + reach * 0.7), new Color(colors.paper), [reach, 4])
  return builder.build('sway')
}

/** Short lines of two or three crests. */
function createWaves({ radius, coast }: CityLayout): BufferGeometry {
  const builder = createBuilder()
  const random = createRandom(7)
  const timing = createRandom(11)
  const foam = new Color(colors.paper).lerp(new Color(colors.sea), 0.35)
  const size = 0.5 + radius * 0.028
  for (let i = 0; i < WAVES; i++) {
    const angle = random() * Math.PI * 2
    const distance = coastDistance(coast, angle) * 1.05 + 3.2 + size + random() * radius * 1.9
    const x = Math.sin(angle) * distance
    const z = Math.cos(angle) * distance
    const crests = random() < 0.5 ? 2 : 3
    const steps = crests * 8
    const wave = Array.from({ length: steps + 1 }, (_, step): Point => {
      const t = (step / steps) * crests
      return [x + (t - crests / 2) * size, z + Math.abs(Math.sin(t * Math.PI)) * size * 0.32]
    })
    builder.stroke(wave, size * 0.09, foam, [size * 2.4, timing()])
  }
  return builder.build('drift')
}

/**
 * Numbers for the shader, the same for a whole shape. In the sea: how far its edge moves, and a shift
 * in time. For the waves: how far they drift, and where in their life they start.
 */
type Sway = [size: number, shift: number]

const vertexColored = { vertexColors: true, side: DoubleSide, depthWrite: false }

function reflectSky(shader: WebGLProgramParametersWithUniforms) {
  shader.uniforms.reflection = daylight.reflection
  shader.fragmentShader =
    'uniform vec3 reflection;\n' +
    shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      'outgoingLight += reflection;\n#include <opaque_fragment>',
    )
}

/** The edges of the depths move in and out, a little differently at each side of the island. */
function createSeaMaterial(time: IUniform<number>) {
  const material = new MeshBasicMaterial(vertexColored)
  material.onBeforeCompile = (shader) => {
    shader.uniforms.time = time
    shader.vertexShader =
      'uniform float time;\nattribute vec2 sway;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        if (dot(position, position) > 0.0) {
          float angle = atan(position.x, position.z);
          float swell = 0.6 * sin(angle * 3.0 + time * 0.9 + sway.y) + 0.4 * sin(angle * 8.0 - time * 0.6 + sway.y);
          transformed += normalize(position) * sway.x * swell;
        }`,
      )
    reflectSky(shader)
  }
  return material
}

/** Each wave appears, drifts with the wind, disappears, and starts over. */
function createWavesMaterial(time: IUniform<number>) {
  const material = new MeshBasicMaterial({ ...vertexColored, transparent: true })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.time = time
    shader.vertexShader =
      'uniform float time;\nattribute vec2 drift;\nvarying float vFoam;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        float age = fract(drift.y + time / (9.0 + 5.0 * drift.y));
        transformed.xz += vec2(0.45, 0.9) * drift.x * (age - 0.5);
        vFoam = smoothstep(0.0, 0.25, age) * smoothstep(1.0, 0.75, age);`,
      )
    shader.fragmentShader =
      'varying float vFoam;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.a *= vFoam;',
      )
    reflectSky(shader)
  }
  return material
}

/** Follows the coast, and gets rounder farther out. */
function depthLine({ coast, radius }: CityLayout, reach: number, seed: number): Point[] {
  const mean = coast.reduce((sum, distance) => sum + distance, 0) / coast.length
  const roundness = Math.min(0.6, reach)
  return coast.map((distance, i) => {
    const angle = coastAngle(i)
    const wobble = 1 + 0.16 * Math.sin(angle * 3 + seed * 2) + 0.1 * Math.sin(angle * 5 + seed)
    const from = distance + (mean - distance) * roundness
    const far = from + 2.6 + radius * reach * wobble
    return [Math.sin(angle) * far, Math.cos(angle) * far]
  })
}

/** Collects flat shapes into one geometry, so the sea is a single draw call. */
function createBuilder() {
  const positions: number[] = []
  const vertexColors: number[] = []
  const sways: number[] = []
  const add = (color: Color, sway: Sway, ...points: Point[]) => {
    for (const [x, z] of points) {
      positions.push(x, 0, z)
      vertexColors.push(color.r, color.g, color.b)
      sways.push(...sway)
    }
  }
  return {
    /** A filled shape around the origin. */
    disc(edge: Point[], color: Color, sway: Sway) {
      edge.forEach((point, i) => add(color, sway, [0, 0], point, edge[(i + 1) % edge.length]))
    },
    stroke(points: Point[], width: number, color: Color, sway: Sway) {
      const sides = points.map(([x, z], i): [Point, Point] => {
        const before = points[Math.max(0, i - 1)]
        const after = points[Math.min(points.length - 1, i + 1)]
        const [dx, dz] = [after[0] - before[0], after[1] - before[1]]
        const scale = width / 2 / Math.hypot(dx, dz)
        return [
          [x - dz * scale, z + dx * scale],
          [x + dz * scale, z - dx * scale],
        ]
      })
      for (let i = 1; i < sides.length; i++) {
        const [a, b] = sides[i - 1]
        const [c, d] = sides[i]
        add(color, sway, a, b, c, b, d, c)
      }
    },
    build(swayName: string) {
      const geometry = new BufferGeometry()
      geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
      geometry.setAttribute('color', new Float32BufferAttribute(vertexColors, 3))
      geometry.setAttribute(swayName, new Float32BufferAttribute(sways, 2))
      return geometry
    },
  }
}
