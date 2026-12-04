import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DoubleSide, MeshBasicMaterial, Object3D, type InstancedMesh, type IUniform } from 'three'
import { bird } from '../theme'
import { daylight } from './daylight'
import type { CityLayout } from './layout'
import { assemble, flat, mirrored, visibleSize, type Corners, type Part } from './parts'
import { createRandom } from './random'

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

const pose = new Object3D()

/** Gulls in small flocks. They sleep at night. */
export function Birds({ layout, time }: { layout: CityLayout; time: IUniform<number> }) {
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
    const awake = 1 - daylight.night.value
    mesh.current.visible = awake > 0.01
    material.color.copy(daylight.onGround)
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
        pose.scale.setScalar(visibleSize(size * awake, pose.position, camera))
        pose.updateMatrix()
        mesh.current.setMatrixAt(i * BIRDS + member, pose.matrix)
      }
    })
    mesh.current.instanceMatrix.needsUpdate = true
  })

  return (
    <instancedMesh
      ref={mesh}
      args={[birdModel, material, FLOCKS * BIRDS]}
      frustumCulled={false} // the birds don't stay where they were first measured
      raycast={() => undefined}
      dispose={null}
    />
  )
}
