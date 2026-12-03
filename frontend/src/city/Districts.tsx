import { useLayoutEffect, useRef } from 'react'
import type { InstancedMesh } from 'three'
import { colors } from '../theme'
import { placeBox, unitBox } from './boxes'
import type { District } from './layout'

/** The concrete platforms, one per folder. They never move, so their positions are set once. */
export function Districts({ districts }: { districts: District[] }) {
  const mesh = useRef<InstancedMesh>(null!)

  useLayoutEffect(() => {
    const matrices = mesh.current.instanceMatrix
    districts.forEach((district, i) => placeBox(matrices.array, i, district))
    matrices.needsUpdate = true
  }, [districts])

  return (
    <instancedMesh
      ref={mesh}
      args={[unitBox, undefined, districts.length]}
      frustumCulled={false}
      castShadow
      receiveShadow
    >
      <meshStandardMaterial color={colors.plinth} roughness={1} metalness={0} />
    </instancedMesh>
  )
}
