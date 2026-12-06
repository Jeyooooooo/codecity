import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { DoubleSide, MeshStandardMaterial, type IUniform, type Mesh } from 'three'
import { BOAT_MODELS } from './boatModels'
import { coastDistance } from './coast'
import { shineAtNight } from './daylight'
import type { CityLayout } from './layout'
import { createRandom } from './random'

type Point = [x: number, z: number]

interface Kind {
  model: keyof typeof BOAT_MODELS
  length: number // compared with a sailboat
  speed: number // in boat lengths per second
  rocking: number
}

const SAILBOAT: Kind = { model: 'sailboat', length: 1, speed: 0.32, rocking: 1 }
const FISHING: Kind = { model: 'fishing', length: 1.1, speed: 0.22, rocking: 0.9 }

/** One boat in each lane, from the coast outward. The large ships keep to the outer lanes. */
const FLEET: Kind[] = [
  { model: 'motorboat', length: 0.8, speed: 0.75, rocking: 0.7 },
  SAILBOAT,
  FISHING,
  { model: 'ferry', length: 1.8, speed: 0.34, rocking: 0.45 },
  SAILBOAT,
  FISHING,
  { model: 'ship', length: 2.6, speed: 0.18, rocking: 0.25 },
]

export const LANES = FLEET.length

/** The size of a sailboat. Boats grow with the island, so that they stay visible. */
export const boatSize = ({ radius }: CityLayout) => 1 + radius * 0.045

/** Distance from the coast. Whales use the space between two lanes. */
export const laneOffshore = (layout: CityLayout, lane: number) =>
  3 + boatSize(layout) * 1.2 + layout.radius * 0.1 + lane * (boatSize(layout) * 0.8 + layout.radius * 0.03)

export function pointOnLane({ coast }: CityLayout, offshore: number, angle: number): Point {
  const distance = coastDistance(coast, angle) * 1.05 + offshore
  return [Math.sin(angle) * distance, Math.cos(angle) * distance]
}

interface Course {
  kind: Kind
  angle: number // where the boat is now, seen from the middle of the island
  offshore: number
  direction: 1 | -1
  speed: number
  rhythm: number
}

/** Boats of several kinds that go around the island, each in its own lane, so they never meet. */
export function Boats({ layout, time }: { layout: CityLayout; time: IUniform<number> }) {
  const meshes = useRef<Mesh[]>([])
  const size = boatSize(layout)
  const material = useMemo(() => {
    const boatMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 1, side: DoubleSide })
    boatMaterial.onBeforeCompile = shineAtNight
    return boatMaterial
  }, [])
  useEffect(() => () => material.dispose(), [material])
  const courses = useMemo(() => createCourses(layout), [layout])
  const lastTime = useRef(time.value)

  const placeBoats = (seconds: number) => {
    courses.forEach((course, i) => {
      const { kind } = course
      const [x, z] = pointOnLane(layout, course.offshore, course.angle)
      const step = 0.02 * course.direction
      const [nextX, nextZ] = pointOnLane(layout, course.offshore, course.angle + step)
      const [dx, dz] = [nextX - x, nextZ - z]
      course.angle += (course.speed * seconds * step) / Math.hypot(dx, dz)

      const rocking = time.value + course.rhythm
      const { position, rotation, scale } = meshes.current[i]
      position.set(x, size * 0.02 * kind.rocking * (1 + Math.sin(rocking * 1.7)), z)
      rotation.set(
        0.09 * kind.rocking * Math.sin(rocking * 1.2),
        Math.atan2(-dz, dx),
        0.05 * kind.rocking * Math.sin(rocking * 1.7),
        'YXZ', // turn first, then rock
      )
      scale.setScalar(size * kind.length)
    })
  }

  useLayoutEffect(() => placeBoats(0), [courses])
  useFrame(() => {
    const seconds = time.value - lastTime.current
    lastTime.current = time.value
    if (seconds > 0) placeBoats(seconds)
  })

  return courses.map(({ kind }, i) => (
    <mesh
      key={i}
      ref={(mesh) => {
        if (mesh) meshes.current[i] = mesh
      }}
      geometry={BOAT_MODELS[kind.model]}
      material={material}
      raycast={() => undefined}
      dispose={null}
    />
  ))
}

function createCourses(layout: CityLayout): Course[] {
  const random = createRandom(23)
  const size = boatSize(layout)
  return FLEET.map((kind, lane) => ({
    kind,
    angle: (((lane * 3) % LANES) / LANES + random() * 0.08) * Math.PI * 2, // spread around the island
    offshore: laneOffshore(layout, lane),
    direction: lane % 2 === 0 ? 1 : -1,
    speed: size * kind.length * kind.speed * (0.9 + random() * 0.2),
    rhythm: random() * 20,
  }))
}
