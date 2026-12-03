import { Line, useCursor } from '@react-three/drei'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Color, EdgesGeometry, Vector3, type InstancedMesh, type Object3D } from 'three'
import { colors } from '../theme'
import { pickBox, placeBox, unitBox } from './boxes'
import type { Building } from './layout'

const RISE_S = 1.5 // the whole city
const RISE_ONE_S = 0.6 // one district
const COLOR_BLEND_S = 0.3
const LIFT_S = 0.12
const LIFT_HEIGHT = 0.12

// After the scene has been idle, the first frame reports the whole idle time. Limit it so that
// animations don't skip ahead.
const MAX_FRAME_S = 0.05

const flagColor = new Color(colors.flag)
const easeOut = (t: number) => 1 - (1 - t) ** 3
const clamp01 = (t: number) => Math.min(1, Math.max(0, t))

interface BuildingsProps {
  buildings: Building[]
  districtCount: number
  /** The active layer's color for each building. */
  layerColors: Color[]
  hovered: number | null
  selected: number | null
  reducedMotion: boolean
  onHover: (index: number | null) => void
  onSelect?: (index: number) => void
}

/** All buildings in one InstancedMesh, so the whole city takes a single draw call. */
export function Buildings({
  buildings,
  districtCount,
  layerColors,
  hovered,
  selected,
  reducedMotion,
  onHover,
  onSelect,
}: BuildingsProps) {
  const mesh = useRef<InstancedMesh>(null!)
  const hoverOutline = useRef<Object3D>(null)
  const selectOutline = useRef<Object3D>(null)
  const { gl, invalidate } = useThree()
  useCursor(hovered !== null && onSelect !== undefined)

  const instanceColors = useMemo(() => new Float32Array(buildings.length * 3), [buildings])
  const animation = useRef({
    riseTime: 0,
    blendTime: COLOR_BLEND_S,
    fromColors: new Float32Array(0),
    toColors: new Float32Array(0),
    lifts: new Map<number, number>(), // raised buildings: index -> 0 to 1
  })

  // A new layer or selection sets target colors. The frame loop blends toward them.
  useLayoutEffect(() => {
    const state = animation.current
    const isFirst = state.toColors.length === 0
    const target = new Float32Array(buildings.length * 3)
    layerColors.forEach((color, i) => (i === selected ? flagColor : color).toArray(target, i * 3))
    state.fromColors = instanceColors.slice()
    state.toColors = target
    state.blendTime = isFirst || reducedMotion ? COLOR_BLEND_S : 0
    if (state.blendTime === COLOR_BLEND_S) {
      instanceColors.set(target)
      mesh.current.instanceColor!.needsUpdate = true
    }
    invalidate()
  }, [buildings, instanceColors, layerColors, selected, reducedMotion, invalidate])

  useEffect(() => invalidate(), [hovered, invalidate])

  useFrame((_, frameTime) => {
    const state = animation.current
    const dt = Math.min(frameTime, MAX_FRAME_S)
    const matrices = mesh.current.instanceMatrix
    let moved = false

    if (state.riseTime < RISE_S) {
      state.riseTime = reducedMotion ? RISE_S : Math.min(RISE_S, state.riseTime + dt)
      buildings.forEach((building, i) => {
        const height = building.height * riseProgress(state.riseTime, building, districtCount)
        placeBox(matrices.array, i, building, Math.max(height, 0.001))
      })
      moved = true
    }

    if (hovered !== null && !state.lifts.has(hovered)) state.lifts.set(hovered, 0)
    for (const [i, lift] of state.lifts) {
      const target = i === hovered ? 1 : 0
      if (lift === target) continue
      const step = reducedMotion ? 1 : dt / LIFT_S
      const next = clamp01(lift + (target ? step : -step))
      if (next === 0) state.lifts.delete(i)
      else state.lifts.set(i, next)
      const height = buildings[i].height * riseProgress(state.riseTime, buildings[i], districtCount)
      placeBox(matrices.array, i, buildings[i], Math.max(height, 0.001), next * LIFT_HEIGHT)
      moved = true
    }

    if (moved) {
      matrices.needsUpdate = true
      gl.shadowMap.needsUpdate = true
    }

    const blending = state.blendTime < COLOR_BLEND_S
    if (blending) {
      state.blendTime = Math.min(COLOR_BLEND_S, state.blendTime + dt)
      const t = state.blendTime / COLOR_BLEND_S
      for (let i = 0; i < instanceColors.length; i++) {
        instanceColors[i] = state.fromColors[i] + (state.toColors[i] - state.fromColors[i]) * t
      }
      mesh.current.instanceColor!.needsUpdate = true
    }

    for (const [outline, index] of [
      [hoverOutline.current, hovered],
      [selectOutline.current, selected],
    ] as const) {
      if (!outline || index === null) continue
      const { x, y, z, width, height, depth } = buildings[index]
      outline.position.set(x, y + (state.lifts.get(index) ?? 0) * LIFT_HEIGHT, z)
      outline.scale.set(width, height, depth)
    }

    if (moved || blending) invalidate()
  })

  // Ignore hovering while a mouse button is down, because the user is moving the camera.
  const handleMove = (event: ThreeEvent<PointerEvent>) => {
    if (event.buttons === 0 && event.pointerType !== 'touch') onHover(event.instanceId!)
  }
  const handleClick = (event: ThreeEvent<MouseEvent>) => {
    if (event.delta <= 4) onSelect?.(event.instanceId!)
  }

  return (
    <>
      <instancedMesh
        ref={mesh}
        args={[unitBox, undefined, buildings.length]}
        frustumCulled={false}
        castShadow
        receiveShadow
        raycast={(raycaster, hits) => {
          const hit = pickBox(raycaster.ray, buildings)
          if (!hit) return
          const point = raycaster.ray.at(hit.distance, raycaster.ray.origin.clone())
          hits.push({ distance: hit.distance, point, object: mesh.current, instanceId: hit.index })
        }}
        onPointerMove={handleMove}
        onPointerOut={() => onHover(null)}
        onClick={handleClick}
      >
        <meshStandardMaterial roughness={0.95} metalness={0} />
        <instancedBufferAttribute attach="instanceColor" args={[instanceColors, 3]} />
      </instancedMesh>
      {selected !== null && <Outline ref={selectOutline} color={colors['plan-deep']} />}
      {hovered !== null && hovered !== selected && (
        <Outline ref={hoverOutline} color={outlineColorFor(layerColors[hovered])} />
      )}
    </>
  )
}

/** Districts start one after another, and all finish by RISE_S. */
function riseProgress(time: number, building: Building, districtCount: number): number {
  const order = districtCount > 1 ? building.district / (districtCount - 1) : 0
  return easeOut(clamp01((time - order * (RISE_S - RISE_ONE_S)) / RISE_ONE_S))
}

/** Dark lines on light buildings and light lines on dark ones. */
function outlineColorFor(building: Color): string {
  const brightness = 0.2126 * building.r + 0.7152 * building.g + 0.0722 * building.b
  return brightness > 0.2 ? colors['plan-deep'] : colors.model
}

// The 12 edges of the unit box, as pairs of end points
const edgePositions = new EdgesGeometry(unitBox).attributes.position
const boxEdges = Array.from({ length: edgePositions.count }, (_, i) =>
  new Vector3().fromBufferAttribute(edgePositions, i),
)

function Outline({ ref, color }: { ref: React.Ref<Object3D>; color: string }) {
  return (
    <group ref={ref}>
      <Line points={boxEdges} segments lineWidth={2} color={color} />
    </group>
  )
}
