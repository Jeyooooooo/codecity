import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  MeshBasicMaterial,
  Object3D,
  type InstancedMesh,
  type IUniform,
} from 'three'
import { airplane, bird, colors } from '../theme'
import { TERRACE_HEIGHT, type CityLayout } from './layout'
import {
  assemble,
  flat,
  fromAbove,
  fromSide,
  mirrored,
  visibleSize,
  type Corners,
  type Part,
} from './parts'
import { createRandom } from './random'
import { SUN_DIRECTION } from './sun'

interface SkyProps {
  layout: CityLayout
  time: IUniform<number>
}

/** Airplanes and birds above the island. */
export function Sky(props: SkyProps) {
  return (
    <>
      <Airplanes {...props} />
      <Birds {...props} />
    </>
  )
}

const shared = { frustumCulled: false, raycast: () => undefined, dispose: null }
const pose = new Object3D()
pose.rotation.order = 'YXZ' // turn first, then lean

// --- Airplanes -----------------------------------------------------------------------------------

const WING: Corners = [
  [0.14, 0.04],
  [-0.06, 0.52],
  [-0.15, 0.52],
  [-0.1, 0.04],
]
const TAIL: Corners = [
  [-0.34, 0.02],
  [-0.45, 0.2],
  [-0.52, 0.2],
  [-0.48, 0.02],
]
const FIN: Corners = [
  [-0.28, 0.04],
  [-0.44, 0.25],
  [-0.53, 0.25],
  [-0.47, 0.02],
]
const COCKPIT: Corners = [
  [0.27, 0.03],
  [0.37, 0.03],
  [0.33, 0.066],
  [0.27, 0.066],
]

/** One unit long, and pointing to +x. */
const airplaneModel = assemble([
  [airplane.body, new CylinderGeometry(0.06, 0.06, 0.66, 10).rotateZ(-Math.PI / 2)],
  [airplane.body, new ConeGeometry(0.06, 0.15, 10).rotateZ(-Math.PI / 2).translate(0.405, 0, 0)],
  [airplane.body, new ConeGeometry(0.06, 0.2, 10).rotateZ(Math.PI / 2).translate(-0.43, 0, 0)],
  [airplane.window, fromSide(COCKPIT, 0.07)],
  [airplane.tail, fromSide(FIN, 0.02)],
  ...[WING, mirrored(WING)].map((wing): Part => [airplane.wing, fromAbove(wing, -0.03, 0.018)]),
  ...[TAIL, mirrored(TAIL)].map((tail): Part => [airplane.tail, fromAbove(tail, 0.02, 0.014)]),
  ...[-0.2, 0.2].map((z): Part => {
    const jet = new CylinderGeometry(0.028, 0.024, 0.13, 8).rotateZ(-Math.PI / 2)
    return [airplane.tail, jet.translate(0.08, -0.055, z)]
  }),
])

/** Its outline from above. It's a single shape, so a transparent shadow is equally dark everywhere. */
const airplaneShadow = (() => {
  const half: Corners = [
    [0.48, 0],
    [0.34, 0.06],
    [0.13, 0.06],
    WING[1],
    WING[2],
    [-0.1, 0.06],
    [-0.35, 0.05],
    TAIL[1],
    TAIL[2],
    [-0.48, 0.02],
  ]
  return flat([...half, ...mirrored(half.slice(1))])
})()

/** Oval rounds that cross the island and turn back above the sea. Sizes are shares of the island. */
const ROUNDS = [
  { long: 1.9, wide: 0.62, angle: 0.5, start: 0.5, direction: 1 },
  { long: 2.3, wide: 0.8, angle: 2.2, start: 3.5, direction: -1 },
]

function Airplanes({ layout, time }: SkyProps) {
  const planes = useRef<InstancedMesh>(null!)
  const shadows = useRef<InstancedMesh>(null!)
  const { radius, maxHeight, districts } = layout
  const size = 1.4 + radius * 0.075
  const highestGround = useMemo(
    () => Math.max(...districts.map(({ y }) => y)) + TERRACE_HEIGHT * 0.3,
    [districts],
  )

  useFrame(({ camera }) => {
    ROUNDS.forEach(({ long, wide, angle, start, direction }, i) => {
      const t = start + (direction * time.value * size * 1.1) / (radius * (long + wide) * 0.5)
      const along = Math.cos(t) * long
      const aside = (Math.sin(t) - 0.75) * wide
      const forward = -Math.sin(t) * long * direction
      const sideways = Math.cos(t) * wide * direction
      const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
      const heading = Math.atan2(forward * sin - sideways * cos, forward * cos + sideways * sin)
      const turning = (long * wide) / (forward ** 2 + sideways ** 2) // strongest at the ends

      const height = maxHeight + 2.5 + size * (0.8 + i * 0.8)
      pose.position.set(
        (along * cos + aside * sin) * radius,
        height,
        (aside * cos - along * sin) * radius,
      )
      pose.rotation.set(Math.min(0.6, turning * 0.2) * direction, heading, 0)
      pose.scale.setScalar(visibleSize(size, pose.position, camera))
      pose.updateMatrix()
      planes.current.setMatrixAt(i, pose.matrix)

      const [sunX, sunY, sunZ] = SUN_DIRECTION
      const fall = (height - highestGround) / sunY
      pose.position.x -= sunX * fall
      pose.position.z -= sunZ * fall
      pose.position.y = highestGround
      pose.rotation.x = 0
      pose.updateMatrix()
      shadows.current.setMatrixAt(i, pose.matrix)
    })
    planes.current.instanceMatrix.needsUpdate = true
    shadows.current.instanceMatrix.needsUpdate = true
  })

  return (
    <>
      <instancedMesh ref={shadows} args={[airplaneShadow, undefined, ROUNDS.length]} {...shared}>
        <meshBasicMaterial
          color={colors.ink}
          transparent
          opacity={0.2}
          depthWrite={false}
          side={DoubleSide}
        />
      </instancedMesh>
      <instancedMesh ref={planes} args={[airplaneModel, undefined, ROUNDS.length]} {...shared}>
        <meshStandardMaterial vertexColors roughness={1} />
      </instancedMesh>
    </>
  )
}

// --- Birds ---------------------------------------------------------------------------------------

const FLOCKS = 3
const BIRDS = 5 // in each flock

const BIRD_BODY: Corners = [
  [0.24, 0],
  [0.12, 0.05],
  [-0.14, 0.04],
  [-0.26, 0.07],
  [-0.26, -0.07],
  [-0.14, -0.04],
  [0.12, -0.05],
]
const INNER_WING: Corners = [
  [0.1, 0.03],
  [0.12, 0.26],
  [-0.02, 0.26],
  [-0.08, 0.03],
]
const OUTER_WING: Corners = [
  [0.12, 0.26],
  [0.03, 0.42],
  [-0.05, 0.42],
  [-0.02, 0.26],
]
const WING_TIP: Corners = [
  [0.03, 0.42],
  [-0.12, 0.56],
  [-0.05, 0.42],
]

/** A gull, about one unit wide and pointing to +x. The shader moves its wings. */
const birdModel = assemble([
  [bird.body, flat(BIRD_BODY)],
  ...[(wing: Corners) => wing, mirrored].flatMap((side): Part[] => [
    [bird.wing, flat(side(INNER_WING))],
    [bird.wing, flat(side(OUTER_WING))],
    [bird.tip, flat(side(WING_TIP))],
  ]),
])

/** The birds beat their wings for a while, and then they glide. */
function createBirdMaterial(time: IUniform<number>) {
  const material = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.time = time
    shader.vertexShader =
      'uniform float time;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        float wing = abs(position.z);
        float rhythm = float(gl_InstanceID) * 1.7;
        float effort = smoothstep(-0.5, 0.3, sin(time * 0.7 + rhythm));
        float beat = effort * sin(time * 8.0 + rhythm - wing * 2.0);
        transformed.y += wing * (0.22 + beat * 0.75) - max(0.0, wing - 0.26) * 0.35;`,
      )
  }
  return material
}

function Birds({ layout, time }: SkyProps) {
  const mesh = useRef<InstancedMesh>(null!)
  const { radius, maxHeight } = layout
  const size = 0.55 + radius * 0.02
  const material = useMemo(() => createBirdMaterial(time), [time])
  useEffect(() => () => material.dispose(), [material])
  const flocks = useMemo(() => {
    const random = createRandom(31)
    return Array.from({ length: FLOCKS }, (_, i) => ({
      reach: radius * (0.45 + i * 0.28),
      turn: random() * Math.PI * 2,
      start: random() * 100,
      direction: i % 2 === 0 ? 1 : -1,
    }))
  }, [radius])

  useFrame(({ camera }) => {
    flocks.forEach(({ reach, turn, start, direction }, i) => {
      // Rounds that keep changing their shape, so that a flock doesn't repeat its way
      const placeAt = (seconds: number) => {
        const t = start + (seconds * direction * size * 1.5) / reach
        const distance = reach * (1 + 0.3 * Math.sin(t * 1.7) + 0.2 * Math.sin(t * 0.63))
        return [Math.sin(t + turn) * distance, Math.cos(t + turn) * distance]
      }
      const [x, z] = placeAt(time.value)
      const [nextX, nextZ] = placeAt(time.value + 0.1)
      const heading = Math.atan2(z - nextZ, nextX - x)
      const [forwardX, forwardZ] = [Math.cos(heading), -Math.sin(heading)]

      for (let member = 0; member < BIRDS; member++) {
        // A loose V behind the first bird
        const row = Math.ceil(member / 2)
        const sway = Math.sin(time.value * 0.8 + member * 2.1 + i)
        const behind = row * (1.05 + sway * 0.15) * size
        const aside = row * (0.95 + sway * 0.1) * size * (member % 2 === 0 ? 1 : -1)
        pose.position.set(
          x - forwardX * behind - forwardZ * aside,
          maxHeight + 0.8 + size * (0.6 + i * 1.1 + sway * 0.2),
          z - forwardZ * behind + forwardX * aside,
        )
        pose.rotation.set(0, heading, 0)
        pose.scale.setScalar(visibleSize(size, pose.position, camera))
        pose.updateMatrix()
        mesh.current.setMatrixAt(i * BIRDS + member, pose.matrix)
      }
    })
    mesh.current.instanceMatrix.needsUpdate = true
  })

  return <instancedMesh ref={mesh} args={[birdModel, material, FLOCKS * BIRDS]} {...shared} />
}
