import { OrbitControls } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useLayoutEffect, useRef, type ComponentRef } from 'react'
import { MathUtils, Vector3, type PerspectiveCamera } from 'three'
import type { CityLayout } from './layout'

export const FIELD_OF_VIEW = 30 // a long lens keeps verticals nearly parallel, like a model photo

const START_DIRECTION = new Vector3(0.55, 0.72, 1).normalize() // from the center to the camera
const START_MARGIN = 1.12
const MAX_POLAR_ANGLE = MathUtils.degToRad(84) // stops just above the ground

interface CameraControlsProps {
  layout: CityLayout
  reducedMotion: boolean
}

/** Orbit, zoom, and pan, limited so the city can't be lost or seen from below. */
export function CameraControls({ layout, reducedMotion }: CameraControlsProps) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null!)
  const camera = useThree((state) => state.camera) as PerspectiveCamera
  const startDistance = useRef(fitDistance(layout, camera)).current

  useLayoutEffect(() => {
    camera.position.copy(START_DIRECTION).multiplyScalar(startDistance)
    camera.near = startDistance / 200
    camera.far = startDistance * 10
    camera.updateProjectionMatrix()
    controls.current.target.set(0, 0, 0)
    controls.current.update()
  }, [camera, startDistance])

  const keepTargetInCity = () => {
    const { target } = controls.current
    const before = target.clone()
    target.x = MathUtils.clamp(target.x, -layout.width / 2, layout.width / 2)
    target.z = MathUtils.clamp(target.z, -layout.depth / 2, layout.depth / 2)
    target.y = 0
    camera.position.add(target).sub(before) // move together, so the view doesn't turn
  }

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping={!reducedMotion}
      dampingFactor={0.12}
      screenSpacePanning={false}
      zoomToCursor
      maxPolarAngle={MAX_POLAR_ANGLE}
      minDistance={Math.min(5, startDistance / 2)}
      maxDistance={startDistance * 1.8}
      onChange={keepTargetInCity}
    />
  )
}

/** How far the camera must be for the whole city to fit in the window. */
export function fitDistance(layout: CityLayout, camera: PerspectiveCamera): number {
  const tanY = Math.tan(MathUtils.degToRad(FIELD_OF_VIEW / 2))
  const tanX = tanY * camera.aspect
  const right = new Vector3(0, 1, 0).cross(START_DIRECTION).normalize()
  const up = START_DIRECTION.clone().cross(right)

  let distance = 0
  for (const x of [-layout.width / 2, layout.width / 2]) {
    for (const y of [0, layout.maxHeight]) {
      for (const z of [-layout.depth / 2, layout.depth / 2]) {
        const corner = new Vector3(x, y, z)
        const sideways = Math.max(
          Math.abs(corner.dot(right)) / tanX,
          Math.abs(corner.dot(up)) / tanY,
        )
        distance = Math.max(distance, sideways + corner.dot(START_DIRECTION))
      }
    }
  }
  return distance * START_MARGIN
}
