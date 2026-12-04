import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { MeshStandardMaterial, type Group } from 'three'
import { colors } from '../theme'
import { daylight } from './daylight'
import type { Building } from './layout'

const PIN_HEIGHT = 1.1
// At this camera distance the pin has its real size. Farther away it grows, to stay visible.
const FULL_SIZE_DISTANCE = 28

// It shines a little at night, so that it keeps its color.
const material = new MeshStandardMaterial({ color: colors.pin, emissive: colors.pin, roughness: 1 })

/** A map pin standing on the roof of the selected building. */
export function MapPin({ building }: { building: Building }) {
  const pin = useRef<Group>(null!)
  const roof = building.y + building.height + building.roof * 0.6

  useFrame(({ camera }) => {
    material.emissiveIntensity = daylight.night.value * 0.8
    const distance = camera.position.distanceTo(pin.current.position)
    pin.current.scale.setScalar(Math.max(1, distance / FULL_SIZE_DISTANCE))
  })

  return (
    <group ref={pin} position={[building.x, roof, building.z]}>
      <mesh position-y={PIN_HEIGHT / 2} material={material} dispose={null}>
        <cylinderGeometry args={[0.025, 0.025, PIN_HEIGHT, 8]} />
      </mesh>
      <mesh position-y={PIN_HEIGHT} material={material} dispose={null}>
        <sphereGeometry args={[0.17, 24, 16]} />
      </mesh>
    </group>
  )
}
