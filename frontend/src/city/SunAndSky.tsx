import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useRef } from 'react'
import {
  Vector3,
  type AmbientLight,
  type Color,
  type DirectionalLight,
  type Fog,
  type ShadowMaterial,
} from 'three'
import { colors } from '../theme'
import { useReducedMotion } from '../useMediaQuery'
import { MAX_FRAME_S } from './Buildings'
import { useStartDistance, type Insets } from './CameraControls'
import { clock } from './clock'
import { daylight, pageColorsAt, updateDaylight } from './daylight'
import type { CityLayout } from './layout'

const TO_NEUTRAL_S = 0.6
const SHADOW_OPACITY = 0.28
const MANY_BUILDINGS = 1500
const SHADOW_STEP = { few: 0.002, many: 0.004 } // radians that the sun moves before shadows are redrawn

interface SunAndSkyProps {
  layout: CityLayout
  insets: Insets
  /** Shows the light of noon, whatever time it is */
  neutral: boolean
}

/**
 * The sun or the moon, the light of the sky, and the color of the open water. The water fades into
 * the background, so the island has no horizon behind it.
 */
export function SunAndSky({ layout, insets, neutral }: SunAndSkyProps) {
  const sun = useRef<DirectionalLight>(null!)
  const sky = useRef<AmbientLight>(null!)
  const background = useRef<Color>(null!)
  const fog = useRef<Fog>(null!)
  const seaShadow = useRef<ShadowMaterial>(null!)
  const neutrality = useRef(neutral ? 1 : 0)
  const shadowsFrom = useRef(new Vector3())
  const { gl, invalidate } = useThree()
  const reducedMotion = useReducedMotion()
  const distance = useStartDistance(layout, insets)
  const reach = layout.radius * 1.15 + 4
  const shadowStep = layout.buildings.length > MANY_BUILDINGS ? SHADOW_STEP.many : SHADOW_STEP.few

  useLayoutEffect(() => {
    // Shadows are redrawn only when the sun or the buildings move. Buildings sets needsUpdate too.
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
    sun.current.shadow.camera.updateProjectionMatrix()
  }, [gl, reach])

  useLayoutEffect(() => invalidate(), [neutral, invalidate])
  useEffect(() => {
    const page = document.documentElement.style
    const update = () => {
      for (const [name, color] of Object.entries(pageColorsAt(clock.hour))) page.setProperty(name, color)
      invalidate()
    }
    update()
    const unsubscribe = clock.subscribe(update)
    return () => {
      unsubscribe()
      Object.keys(pageColorsAt(clock.hour)).forEach((name) => page.removeProperty(name))
    }
  }, [invalidate])

  useFrame((_, frameTime) => {
    const goal = neutral ? 1 : 0
    if (neutrality.current !== goal) {
      const step = reducedMotion ? 1 : Math.min(frameTime, MAX_FRAME_S) / TO_NEUTRAL_S
      neutrality.current =
        goal === 1 ? Math.min(1, neutrality.current + step) : Math.max(0, neutrality.current - step)
      if (neutrality.current !== goal) invalidate()
    }
    updateDaylight(clock.hour, neutrality.current)

    background.current.copy(daylight.sea)
    fog.current.color.copy(daylight.sea)
    sky.current.color.copy(daylight.sky)
    sky.current.intensity = Math.PI * daylight.skyStrength
    sun.current.color.copy(daylight.sun)
    sun.current.intensity = Math.PI * daylight.sunStrength
    seaShadow.current.opacity = SHADOW_OPACITY * daylight.shadow
    if (shadowsFrom.current.angleTo(daylight.direction) > shadowStep) {
      shadowsFrom.current.copy(daylight.direction)
      sun.current.position.copy(daylight.direction).multiplyScalar(reach * 2.8)
      gl.shadowMap.needsUpdate = true
    }
  })

  return (
    <>
      <color ref={background} attach="background" args={[colors.sea]} />
      <fog ref={fog} attach="fog" args={[colors.sea, distance * 2.4, distance * 6]} />
      <ambientLight ref={sky} />
      <directionalLight
        ref={sun}
        castShadow
        shadow-mapSize={layout.buildings.length > 500 ? [4096, 4096] : [2048, 2048]}
        shadow-normalBias={0.02}
        shadow-bias={-0.0004}
        shadow-camera-left={-reach}
        shadow-camera-right={reach}
        shadow-camera-top={reach}
        shadow-camera-bottom={-reach}
        shadow-camera-near={0.1}
        shadow-camera-far={reach * 5}
      />
      <mesh rotation-x={-Math.PI / 2} position-y={0.008} receiveShadow>
        <circleGeometry args={[layout.radius * 1.06 + 2.5, 64]} />
        <shadowMaterial ref={seaShadow} color={colors.ink} depthWrite={false} />
      </mesh>
    </>
  )
}
