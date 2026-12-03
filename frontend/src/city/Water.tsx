import { useEffect, useMemo } from 'react'
import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute } from 'three'
import { boat, colors, depths } from '../theme'
import { coastAngle, coastDistance } from './coast'
import { shoreline } from './Land'
import type { CityLayout } from './layout'
import { createRandom } from './random'

type Point = [x: number, z: number]

/** The sea as on a chart: lighter where it's shallow, with a few waves and sailing boats. */
export function Water({ layout }: { layout: CityLayout }) {
  const sea = useMemo(() => createSea(layout), [layout])
  const boats = useMemo(() => createBoats(layout), [layout])
  useEffect(
    () => () => {
      sea.dispose()
      boats.dispose()
    },
    [sea, boats],
  )
  return (
    <>
      {/* Everything lies at the same height. It's painted in order, before the rest of the scene. */}
      <mesh geometry={sea} renderOrder={-1} raycast={() => undefined}>
        <meshBasicMaterial vertexColors side={DoubleSide} depthWrite={false} />
      </mesh>
      <mesh geometry={boats} raycast={() => undefined}>
        <meshBasicMaterial vertexColors side={DoubleSide} />
      </mesh>
    </>
  )
}

// How far each depth reaches beyond the coast, as a share of the island's size, deepest first.
const DEPTH_REACH = [1.05, 0.58, 0.24]
const WAVES = 90
const BOATS = 6

function createSea(layout: CityLayout): BufferGeometry {
  const { radius, coast } = layout
  const builder = createBuilder()
  const line = new Color(colors.shallows)
  const lineWidth = 0.03 + radius * 0.0035

  DEPTH_REACH.forEach((reach, i) => {
    const edge = depthLine(layout, reach, i)
    builder.disc(edge, new Color(depths[i]))
    builder.stroke([...edge, edge[0]], lineWidth, line)
  })
  builder.disc(shoreline(layout, 1.05, 2.2), line)

  const random = createRandom(7)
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
    builder.stroke(wave, size * 0.09, foam)
  }
  return builder.build()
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
  const add = (color: Color, ...points: Point[]) => {
    for (const [x, z] of points) {
      positions.push(x, 0, z)
      vertexColors.push(color.r, color.g, color.b)
    }
  }
  return {
    /** A filled shape around the origin. */
    disc(edge: Point[], color: Color) {
      edge.forEach((point, i) => add(color, [0, 0], point, edge[(i + 1) % edge.length]))
    },
    stroke(points: Point[], width: number, color: Color) {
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
        add(color, a, b, c, b, d, c)
      }
    },
    build() {
      const geometry = new BufferGeometry()
      geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
      geometry.setAttribute('color', new Float32BufferAttribute(vertexColors, 3))
      return geometry
    },
  }
}

/** One boat, about one unit long, as triangles with a color each. */
const BOAT: [color: string, ...corners: [number, number, number][]][] = (() => {
  const bow = [0.62, 0.2, 0] as [number, number, number]
  const deck = (x: number, z: number) => [x, 0.2, z] as [number, number, number]
  const keel = (x: number, z: number) => [x, 0, z] as [number, number, number]
  const sides = [-1, 1].flatMap((side): [string, ...[number, number, number][]][] => [
    [boat.hull, deck(-0.45, side * 0.2), keel(-0.38, side * 0.12), keel(0.35, 0)],
    [boat.hull, deck(-0.45, side * 0.2), keel(0.35, 0), bow],
  ])
  return [
    ...sides,
    [boat.stern, deck(-0.45, -0.2), deck(-0.45, 0.2), keel(-0.38, 0.12)],
    [boat.stern, deck(-0.45, -0.2), keel(-0.38, 0.12), keel(-0.38, -0.12)],
    [boat.deck, deck(-0.45, -0.2), deck(-0.45, 0.2), bow],
    [boat.sail, [0.02, 0.3, 0], [0.02, 1.25, 0], [-0.5, 0.34, 0.12]],
    [boat.jib, [0.09, 0.3, 0], [0.09, 1.08, 0], [0.56, 0.3, 0.08]],
  ]
})()

function createBoats({ coast, radius }: CityLayout): BufferGeometry {
  const positions: number[] = []
  const vertexColors: number[] = []
  const random = createRandom(23)
  const size = 1 + radius * 0.045
  for (let i = 0; i < BOATS; i++) {
    const angle = ((i + random() * 0.6) / BOATS) * Math.PI * 2
    const distance = coastDistance(coast, angle) * 1.05 + 3 + size + radius * (0.1 + random() * 0.32)
    const turn = random() * Math.PI * 2
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
    for (const [color, ...corners] of BOAT) {
      const { r, g, b } = new Color(color)
      for (const [x, y, z] of corners) {
        positions.push(
          Math.sin(angle) * distance + (x * cos + z * sin) * size,
          y * size,
          Math.cos(angle) * distance + (z * cos - x * sin) * size,
        )
        vertexColors.push(r, g, b)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(vertexColors, 3))
  return geometry
}
