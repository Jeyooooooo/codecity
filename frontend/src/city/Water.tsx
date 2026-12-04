import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  MeshBasicMaterial,
  Object3D,
  type InstancedMesh,
  type IUniform,
} from 'three'
import { boat, colors, depths } from '../theme'
import { coastAngle, coastDistance } from './coast'
import { shoreline } from './Land'
import type { CityLayout } from './layout'
import { createRandom } from './random'

type Point = [x: number, z: number]

interface WaterProps {
  layout: CityLayout
  moving: boolean
}

/** The sea as on a chart: lighter where it's shallow, with drifting waves and sailing boats. */
export function Water({ layout, moving }: WaterProps) {
  const time = useSeaTime(moving)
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
  return (
    <>
      {/* Everything lies at the same height. It's painted in order, before the rest of the scene. */}
      <mesh geometry={sea} material={seaMaterial} renderOrder={-1} raycast={() => undefined} />
      <mesh geometry={waves} material={wavesMaterial} raycast={() => undefined} />
      <Boats layout={layout} time={time} />
    </>
  )
}

const FRAME_MS = 1000 / 30 // enough for slow movements, at half the work
const SLOW_FRAME_MS = 55
const MAX_SLOW_FRAMES = 20
const MAX_STEP_S = 0.1 // after a pause, continue where it stopped

/**
 * Seconds that the sea has been moving. The rest of the scene only draws when something changes, so
 * this asks for frames. It gives up on computers that can't keep up, so that the city stays usable.
 */
function useSeaTime(moving: boolean): IUniform<number> {
  const invalidate = useThree((state) => state.invalidate)
  const time = useRef<IUniform<number>>({ value: 0 }).current

  useEffect(() => {
    if (!moving) return
    let request = 0
    let previous = 0
    let drawn = 0
    let slowFrames = 0
    const tick = (now: number) => {
      slowFrames = now - previous > SLOW_FRAME_MS ? slowFrames + 1 : 0
      previous = now
      if (slowFrames > MAX_SLOW_FRAMES) return
      if (now - drawn > FRAME_MS - 4) {
        drawn = now
        invalidate()
      }
      request = requestAnimationFrame(tick)
    }
    request = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(request)
  }, [moving, invalidate])

  useFrame((_, frameTime) => {
    if (moving) time.value += Math.min(frameTime, MAX_STEP_S)
  })
  return time
}

// How far each depth reaches beyond the coast, as a share of the island's size, deepest first.
const DEPTH_REACH = [1.05, 0.58, 0.24]
const WAVES = 90
const BOATS = 6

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

/** One boat, about one unit long and pointing to +x, as triangles with a color each. */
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
    ...[-1, 1].map((side): [string, ...[number, number, number][]] => [
      colors.paper, // the wake
      [-0.42, 0.01, side * 0.1],
      [-0.5, 0.01, side * 0.19],
      [-1.3, 0.01, side * 0.42],
    ]),
  ]
})()

const boatGeometry = (() => {
  const geometry = new BufferGeometry()
  const positions = BOAT.flatMap(([, ...corners]) => corners.flat())
  const vertexColors = BOAT.flatMap(([color, ...corners]) => {
    const { r, g, b } = new Color(color)
    return corners.flatMap(() => [r, g, b])
  })
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(vertexColors, 3))
  return geometry
})()

interface Course {
  angle: number // where the boat is now, seen from the middle of the island
  offshore: number
  direction: 1 | -1
  speed: number
  rhythm: number
}

/** Boats that sail around the island. */
function Boats({ layout, time }: { layout: CityLayout; time: IUniform<number> }) {
  const mesh = useRef<InstancedMesh>(null!)
  const size = 1 + layout.radius * 0.045
  const courses = useMemo(() => createCourses(layout, size), [layout, size])
  const lastTime = useRef(time.value)

  const placeBoats = (seconds: number) => {
    courses.forEach((course, i) => {
      const [x, z] = positionOn(course, layout, course.angle)
      const step = 0.02 * course.direction
      const [nextX, nextZ] = positionOn(course, layout, course.angle + step)
      const [dx, dz] = [nextX - x, nextZ - z]
      course.angle += (course.speed * seconds * step) / Math.hypot(dx, dz)

      const rocking = time.value + course.rhythm
      pose.position.set(x, size * 0.02 * (1 + Math.sin(rocking * 1.7)), z)
      pose.rotation.set(0.09 * Math.sin(rocking * 1.2), Math.atan2(-dz, dx), 0.05 * Math.sin(rocking * 1.7))
      pose.scale.setScalar(size)
      pose.updateMatrix()
      mesh.current.setMatrixAt(i, pose.matrix)
    })
    mesh.current.instanceMatrix.needsUpdate = true
  }

  useLayoutEffect(() => placeBoats(0), [courses])
  useFrame(() => {
    const seconds = time.value - lastTime.current
    lastTime.current = time.value
    if (seconds > 0) placeBoats(seconds)
  })

  return (
    <instancedMesh
      ref={mesh}
      args={[boatGeometry, undefined, BOATS]}
      frustumCulled={false} // the boats don't stay where they were first measured
      raycast={() => undefined}
      dispose={null}
    >
      <meshBasicMaterial vertexColors side={DoubleSide} />
    </instancedMesh>
  )
}

const pose = new Object3D()
pose.rotation.order = 'YXZ' // turn first, then rock

/** Each boat keeps its own distance from the coast, so that they can pass each other. */
function createCourses({ radius }: CityLayout, size: number): Course[] {
  const random = createRandom(23)
  return Array.from({ length: BOATS }, (_, i) => {
    const lane = (i * 5 + 2) % BOATS // neighbors don't sail in neighboring lanes
    return {
      angle: ((i + random() * 0.6) / BOATS) * Math.PI * 2,
      offshore: 3 + size + radius * 0.1 + lane * (size * 0.75 + radius * 0.03),
      direction: lane % 2 === 0 ? 1 : -1,
      speed: size * (0.28 + random() * 0.14),
      rhythm: random() * 20,
    }
  })
}

function positionOn({ offshore }: Course, { coast }: CityLayout, angle: number): Point {
  const distance = coastDistance(coast, angle) * 1.05 + offshore
  return [Math.sin(angle) * distance, Math.cos(angle) * distance]
}
