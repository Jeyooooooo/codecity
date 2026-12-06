import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import {
  MathUtils,
  MeshStandardMaterial,
  Plane,
  RingGeometry,
  Vector3,
  type Group,
  type IUniform,
  type Mesh,
} from 'three'
import { colors, whale } from '../theme'
import { boatSize, LANES, laneOffshore, pointOnLane } from './Boats'
import { assemble, fromAbove, fromSide, mirrored, round, type Corners, type Part } from './parts'
import type { CityLayout } from './layout'
import { createRandom } from './random'

const FLUKE: Corners = [[-0.46, 0.01], [-0.53, 0.08], [-0.62, 0.17], [-0.66, 0.15], [-0.6, 0.05], [-0.6, 0.01]]
const FLIPPER: Corners = [[0.22, 0.08], [0.12, 0.26], [0.06, 0.25], [0.12, 0.08]]

/** A humpback whale, one unit long and pointing to +x */
const whaleModel = assemble([
  [
    whale.body,
    round([[-0.5, 0], [-0.44, 0.03], [-0.25, 0.08], [0.05, 0.115], [0.3, 0.105], [0.45, 0.07], [0.52, 0.03], [0.53, 0]]).scale(1, 0.85, 1),
  ],
  [whale.fin, fromSide([[-0.12, 0.07], [-0.2, 0.14], [-0.24, 0.14], [-0.22, 0.06]], 0.02)],
  ...[FLUKE, mirrored(FLUKE)].map((side): Part => [whale.fin, fromAbove(side, -0.008, 0.016)]),
  ...[FLIPPER, mirrored(FLIPPER)].map((side): Part => [whale.fin, fromAbove(side, -0.065, 0.012)]),
])

/** The breath of a whale: a column of spray, one unit high */
const spoutModel = round([[0, 0], [0.12, 0.12], [0.45, 0.3], [0.72, 0.6], [0.9, 0.55], [1, 0]]).rotateZ(Math.PI / 2)
const ringModel = new RingGeometry(0.85, 1, 40).rotateX(-Math.PI / 2)

// What a whale does in a visit, in seconds. It comes up twice to breathe, then dives with its tail up.
const ROLLS = [0, 5] // starts
const ROLL_S = 3.5
const DIVE = 10
const DIVE_S = 4
const VISIT_S = 26 // and then it comes up somewhere else
const SPOUT_S = 2.2
const SPEED = 0.35 // whale lengths per second

interface Pose {
  height: number // of the middle of the whale, in whale lengths
  pitch: number // nose down when more than zero
  /** How far the moment of breaking the surface is, from 0 to 1. The ring of foam grows meanwhile. */
  splash: number
  /** From 0 to 1 while it breathes out */
  spout: number | null
}

/**
 * Whales move along an arc, as if they rolled over a wheel below the surface. In a roll, the wheel is
 * large, so only the back and the fin come out. In a dive, it's small, so the tail rises high.
 */
function poseAt(seconds: number): Pose | null {
  for (const start of ROLLS) {
    const t = (seconds - start) / ROLL_S
    if (t < 0 || t > 1) continue
    const angle = MathUtils.lerp(-0.42, 0.42, t)
    const breath = (seconds - start - 0.5) / SPOUT_S
    return {
      height: -0.035 - 2.6 * (1 - Math.cos(angle)),
      pitch: angle,
      splash: t,
      spout: breath >= 0 && breath <= 1 ? breath : null,
    }
  }
  const t = (seconds - DIVE) / DIVE_S
  if (t < 0 || t > 1) return null
  const steepest = 1.3
  const turn = 0.62 // of the dive. Then the whale goes straight down.
  const angle = MathUtils.lerp(-0.6, steepest, Math.min(1, t / turn))
  const down = Math.max(0, (t - turn) / (1 - turn)) * 1.1
  return {
    height: 0.01 - 0.42 * (1 - Math.cos(angle)) - down * Math.sin(steepest),
    pitch: angle,
    splash: t,
    spout: null,
  }
}

const seaLevel = [new Plane(new Vector3(0, 1, 0), 0)] // hides what's below the water

/** Now and then, whales come up between the lanes of the boats. */
export function Whales({ layout, time }: { layout: CityLayout; time: IUniform<number> }) {
  const gl = useThree((state) => state.gl)
  const count = layout.radius < 10 ? 1 : 2
  const bodyMaterial = useMemo(
    () => new MeshStandardMaterial({ vertexColors: true, roughness: 1, clippingPlanes: seaLevel }),
    [],
  )
  useEffect(() => () => bodyMaterial.dispose(), [bodyMaterial])
  useLayoutEffect(() => {
    gl.localClippingEnabled = true
  }, [gl])

  return Array.from({ length: count }, (_, i) => (
    <Whale key={i} index={i} layout={layout} time={time} bodyMaterial={bodyMaterial} />
  ))
}

interface WhaleProps {
  index: number
  layout: CityLayout
  time: IUniform<number>
  bodyMaterial: MeshStandardMaterial
}

function Whale({ index, layout, time, bodyMaterial }: WhaleProps) {
  // Each whale fades its own spray and foam.
  const materials = useMemo(() => {
    const fading = { roughness: 1, transparent: true, depthWrite: false }
    return {
      spray: new MeshStandardMaterial({ color: whale.spout, ...fading }),
      foam: new MeshStandardMaterial({ color: colors.paper, ...fading }),
    }
  }, [])
  useEffect(() => () => Object.values(materials).forEach((material) => material.dispose()), [materials])
  const group = useRef<Group>(null!)
  const body = useRef<Mesh>(null!)
  const spout = useRef<Mesh>(null!)
  const ring = useRef<Mesh>(null!)
  const length = boatSize(layout) * 1.5
  const firstVisit = 4 + index * 13

  useFrame(() => {
    const elapsed = time.value - firstVisit
    const visit = Math.floor(elapsed / VISIT_S)
    const seconds = elapsed - visit * VISIT_S
    const pose = elapsed >= 0 ? poseAt(seconds) : null
    group.current.visible = pose !== null
    if (!pose) return

    // Each visit is somewhere else, always halfway between two lanes, so that boats pass beside it.
    const random = createRandom(visit * 31 + index * 7 + 1)
    const offshore = laneOffshore(layout, Math.floor(random() * LANES) - 0.5)
    const direction = random() < 0.5 ? 1 : -1
    const start = random() * Math.PI * 2
    const [x0, z0] = pointOnLane(layout, offshore, start)
    const angle = start + (direction * SPEED * length * seconds) / Math.hypot(x0, z0)
    const [x, z] = pointOnLane(layout, offshore, angle)
    const [nextX, nextZ] = pointOnLane(layout, offshore, angle + direction * 0.01)
    group.current.position.set(x, 0, z)
    group.current.rotation.y = Math.atan2(z - nextZ, nextX - x)
    group.current.scale.setScalar(length)

    body.current.position.y = pose.height
    body.current.rotation.z = -pose.pitch
    ring.current.scale.setScalar(0.3 + pose.splash * 0.9)
    materials.foam.opacity = 0.55 * (1 - pose.splash)
    spout.current.visible = pose.spout !== null
    if (pose.spout !== null) {
      const breath = pose.spout
      spout.current.position.x = 0.3 * Math.cos(pose.pitch)
      spout.current.scale.set(0.08 + breath * 0.1, 0.6 * MathUtils.smoothstep(breath, 0, 0.25), 0.08 + breath * 0.1)
      materials.spray.opacity = 0.85 * (1 - MathUtils.smoothstep(breath, 0.35, 1))
    }
  })

  const shared = { raycast: () => undefined, dispose: null }
  return (
    <group ref={group} visible={false}>
      <mesh ref={body} geometry={whaleModel} material={bodyMaterial} {...shared} />
      <mesh ref={ring} geometry={ringModel} material={materials.foam} position-y={0.01} {...shared} />
      <mesh ref={spout} geometry={spoutModel} material={materials.spray} {...shared} />
    </group>
  )
}
