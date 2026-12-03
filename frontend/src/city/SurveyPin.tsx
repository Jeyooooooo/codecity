import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Group } from 'three'
import { colors } from '../theme'
import type { Building } from './layout'

const PIN_HEIGHT = 1.1
// At this camera distance the pin has its real size. Farther away it grows, to stay visible.
const FULL_SIZE_DISTANCE = 28

/** A thin surveyor's pin standing on the roof of the selected building. */
export function SurveyPin({ building }: { building: Building }) {
  const pin = useRef<Group>(null!)
  const roof = building.y + building.height

  useFrame(({ camera }) => {
    const distance = camera.position.distanceTo(pin.current.position)
    pin.current.scale.setScalar(Math.max(1, distance / FULL_SIZE_DISTANCE))
  })

  return (
    <group ref={pin} position={[building.x, roof, building.z]}>
      <mesh position-y={PIN_HEIGHT / 2}>
        <cylinderGeometry args={[0.018, 0.018, PIN_HEIGHT, 8]} />
        <meshStandardMaterial color={colors.flag} roughness={1} />
      </mesh>
      <mesh position-y={PIN_HEIGHT}>
        <sphereGeometry args={[0.09, 20, 14]} />
        <meshStandardMaterial color={colors.flag} roughness={1} />
      </mesh>
    </group>
  )
}
