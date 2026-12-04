import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { DoubleSide, MeshBasicMaterial, MeshStandardMaterial, type IUniform, type Mesh } from 'three'
import { colors } from '../theme'
import { AIRPLANE_MODELS } from './airplaneModels'
import { daylight, shineAtNight } from './daylight'
import { TERRACE_HEIGHT, type CityLayout } from './layout'
import { visibleSize } from './parts'

const SHADOW_OPACITY = 0.2

interface Flight {
  kind: keyof typeof AIRPLANE_MODELS
  size: number
  speed: number
  /** Each airplane has its own height, so they never meet. */
  level: number
  /** The round: an oval that crosses the island and turns back above the sea, in shares of the island */
  long: number
  wide: number
  angle: number
  start: number
  direction: 1 | -1
}

/** Small islands only have the first ones. */
const FLIGHTS: Flight[] = [
  { kind: 'airliner', size: 1.15, speed: 1.2, level: 4, long: 2.3, wide: 0.8, angle: 0.5, start: 0.7, direction: 1 },
  { kind: 'seaplane', size: 0.72, speed: 0.75, level: 0.4, long: 1.5, wide: 0.9, angle: 2.4, start: 2.6, direction: -1 },
  { kind: 'biplane', size: 0.66, speed: 0.65, level: 1.2, long: 1.15, wide: 0.7, angle: 1.2, start: 5, direction: 1 },
  { kind: 'freighter', size: 1.1, speed: 0.85, level: 2.1, long: 2, wide: 0.75, angle: 3.6, start: 1.2, direction: -1 },
  { kind: 'jet', size: 0.85, speed: 1.5, level: 3.1, long: 2.6, wide: 0.9, angle: 5.3, start: 4.4, direction: 1 },
]

interface AirplanesProps {
  layout: CityLayout
  time: IUniform<number>
}

/** Airplanes of different kinds, each with its shadow on the ground. */
export function Airplanes({ layout, time }: AirplanesProps) {
  const { radius, districts } = layout
  const bodyMaterial = useMemo(() => createBodyMaterial(time), [time])
  const shadowMaterial = useMemo(
    () =>
      new MeshBasicMaterial({ color: colors.ink, transparent: true, depthWrite: false, side: DoubleSide }),
    [],
  )
  useEffect(
    () => () => {
      bodyMaterial.dispose()
      shadowMaterial.dispose()
    },
    [bodyMaterial, shadowMaterial],
  )
  useFrame(() => {
    shadowMaterial.opacity = SHADOW_OPACITY * daylight.shadow
  })

  const highestGround = useMemo(
    () => Math.max(...districts.map(({ y }) => y)) + TERRACE_HEIGHT * 0.3,
    [districts],
  )
  const count = radius < 6 ? 2 : radius < 12 ? 3 : FLIGHTS.length
  return FLIGHTS.slice(0, count).map((flight) => (
    <Airplane
      key={flight.kind}
      flight={flight}
      layout={layout}
      time={time}
      highestGround={highestGround}
      bodyMaterial={bodyMaterial}
      shadowMaterial={shadowMaterial}
    />
  ))
}

interface AirplaneProps extends AirplanesProps {
  flight: Flight
  highestGround: number
  bodyMaterial: MeshStandardMaterial
  shadowMaterial: MeshBasicMaterial
}

function Airplane({ flight, layout, time, highestGround, bodyMaterial, shadowMaterial }: AirplaneProps) {
  const airplane = useRef<Mesh>(null!)
  const shadow = useRef<Mesh>(null!)
  const { radius, maxHeight } = layout
  const { model, shadow: outline } = AIRPLANE_MODELS[flight.kind]

  useFrame(({ camera }) => {
    const { long, wide, angle, direction } = flight
    const unit = 1.4 + radius * 0.075
    const t = flight.start + (direction * time.value * unit * flight.speed) / (radius * (long + wide) * 0.5)
    const along = Math.cos(t) * long
    const aside = (Math.sin(t) - 0.75) * wide
    const forward = -Math.sin(t) * long * direction
    const sideways = Math.cos(t) * wide * direction
    const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
    const heading = Math.atan2(forward * sin - sideways * cos, forward * cos + sideways * sin)
    const turning = (long * wide) / (forward ** 2 + sideways ** 2) // strongest at the ends

    const { position, rotation, scale } = airplane.current
    const height = maxHeight + 2.5 + unit * (0.5 + flight.level * 0.5)
    position.set((along * cos + aside * sin) * radius, height, (aside * cos - along * sin) * radius)
    rotation.set(Math.min(0.6, turning * 0.2) * direction, heading, 0, 'YXZ') // turn first, then lean
    scale.setScalar(visibleSize(unit * flight.size, position, camera))

    const toSun = daylight.direction
    const fall = (height - highestGround) / toSun.y
    shadow.current.position.copy(position).addScaledVector(toSun, -fall)
    shadow.current.rotation.y = heading
    shadow.current.scale.copy(scale)
  })

  const shared = { raycast: () => undefined, dispose: null }
  return (
    <>
      <mesh ref={shadow} geometry={outline} material={shadowMaterial} {...shared} />
      <mesh ref={airplane} geometry={model} material={bodyMaterial} {...shared} />
    </>
  )
}

/** Turns the propellers, and lights the windows and the lamps at night. */
function createBodyMaterial(time: IUniform<number>) {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 1 })
  material.onBeforeCompile = (shader) => {
    shineAtNight(shader)
    shader.uniforms.time = time
    shader.vertexShader =
      'uniform float time;\nattribute vec3 hub;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        if (hub.z > 0.5) {
          float turn = time * 17.0;
          vec2 fromHub = position.yz - hub.xy;
          transformed.yz = hub.xy + mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * fromHub;
        }`,
      )
  }
  return material
}
