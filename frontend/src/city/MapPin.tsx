import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Group } from 'three'
import { colors } from '../theme'
import type { Building } from './layout'

const PIN_HEIGHT = 1.1
// At this camera distance the pin has its real size. Farther away it grows, to stay visible.
const FULL_SIZE_DISTANCE = 28

/** A map pin standing on the roof of the selected building. */
export function MapPin({ building }: { building: Building }) {
  const pin = useRef<Group>(null!)
  const roof = building.y + building.height + building.roof * 0.6

  useFrame(({ camera }) => {
    const distance = camera.position.distanceTo(pin.current.position)
    pin.current.scale.setScalar(Math.max(1, distance / FULL_SIZE_DISTANCE))
  })

  return (
    <group ref={pin} position={[building.x, roof, building.z]}>
      <mesh position-y={PIN_HEIGHT / 2}>
        <cylinderGeometry args={[0.025, 0.025, PIN_HEIGHT, 8]} />
        <meshStandardMaterial color={colors.pin} roughness={1} />
      </mesh>
      <mesh position-y={PIN_HEIGHT}>
        <sphereGeometry args={[0.17, 24, 16]} />
        <meshStandardMaterial color={colors.pin} roughness={1} />
      </mesh>
    </group>
  )
}
