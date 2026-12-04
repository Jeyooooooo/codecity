import { Line, useCursor } from '@react-three/drei'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, type ComponentRef } from 'react'
import { Color, InstancedBufferAttribute, InstancedMesh, type Group } from 'three'
import { colors } from '../theme'
import { daylight } from './daylight'
import { KIND_IDS } from './kinds'
import type { Building } from './layout'
import { buildingEdges, createBuildingMaterial, depthMaterial, MODELS } from './models'
import { pickBuilding, placeBuilding } from './placement'
import { hashText } from './random'

const RISE_S = 1.5 // the whole city
const RISE_ONE_S = 0.6 // one neighborhood
export const COLOR_BLEND_S = 0.3
const LIFT_S = 0.12
const LIFT_HEIGHT = 0.14

// After the scene has been idle, the first frame reports the whole idle time. Limit it so that
// animations don't skip ahead.
export const MAX_FRAME_S = 0.05

const pinColor = new Color(colors.pin)
const [inkColor, paperColor] = [new Color(colors.ink), new Color(colors.paper)]
const easeOut = (t: number) => 1 - (1 - t) ** 3
const clamp01 = (t: number) => Math.min(1, Math.max(0, t))

interface BuildingsProps {
  buildings: Building[]
  districtCount: number
  /** The active layer's color for each building, or null to show them in their own materials. */
  layerColors: Color[] | null
  hovered: number | null
  selected: number | null
  reducedMotion: boolean
  onHover: (index: number | null) => void
  onSelect?: (index: number) => void
}

/** One InstancedMesh per kind of building, so the whole city takes four draw calls. */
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
  const hoverOutline = useRef<Group>(null)
  const selectOutline = useRef<Group>(null)
  const { gl, invalidate } = useThree()
  useCursor(hovered !== null && onSelect !== undefined)

  const { meshes, meshOf, slotOf } = useMemo(() => createMeshes(buildings), [buildings])
  useEffect(() => () => meshes.forEach(disposeMesh), [meshes])

  const animation = useRef({
    riseTime: 0,
    blendTime: COLOR_BLEND_S,
    current: new Float32Array(0), // 4 numbers per building: wall color, share of own materials
    from: new Float32Array(0),
    to: new Float32Array(0),
    lifts: new Map<number, number>(), // raised buildings: index -> 0 to 1
  })

  const showPaint = () => {
    const { current } = animation.current
    buildings.forEach((_, i) => {
      const paint = meshOf[i].geometry.attributes.paint as InstancedBufferAttribute
      paint.array.set(current.subarray(i * 4, i * 4 + 4), slotOf[i] * 4)
    })
    meshes.forEach((mesh) => (mesh.geometry.attributes.paint.needsUpdate = true))
  }

  // A new layer or selection sets target colors. The frame loop blends toward them.
  useLayoutEffect(() => {
    const state = animation.current
    const isFirst = state.to.length !== buildings.length * 4
    const target = new Float32Array(buildings.length * 4)
    const own = new Color()
    buildings.forEach((building, i) => {
      const data = i === selected ? pinColor : layerColors?.[i]
      ;(data ?? own.set(building.wallColor)).toArray(target, i * 4)
      target[i * 4 + 3] = data ? 0 : 1
    })
    state.from = isFirst ? target : state.current.slice()
    state.to = target
    state.blendTime = isFirst || reducedMotion ? COLOR_BLEND_S : 0
    if (state.blendTime === COLOR_BLEND_S) {
      state.current = target.slice()
      showPaint()
    }
    invalidate()
  }, [buildings, meshes, layerColors, selected, reducedMotion, invalidate])

  useEffect(() => invalidate(), [hovered, invalidate])

  useFrame((_, frameTime) => {
    const state = animation.current
    const dt = Math.min(frameTime, MAX_FRAME_S)
    let moved = false

    const place = (i: number) => {
      const building = buildings[i]
      const risen = riseProgress(state.riseTime, building, districtCount)
      const height = Math.max(0.001, building.height * risen)
      // Before its turn, a building waits underground together with its roof.
      const lift = (state.lifts.get(i) ?? 0) * LIFT_HEIGHT - (1 - risen) * (building.roof + 0.05)
      placeBuilding(meshOf[i].instanceMatrix.array, slotOf[i], building, height, lift)
      meshOf[i].instanceMatrix.needsUpdate = true
      moved = true
    }

    if (state.riseTime < RISE_S) {
      state.riseTime = reducedMotion ? RISE_S : Math.min(RISE_S, state.riseTime + dt)
      buildings.forEach((_, i) => place(i))
    }

    if (hovered !== null && !state.lifts.has(hovered)) state.lifts.set(hovered, 0)
    for (const [i, lift] of state.lifts) {
      const target = i === hovered ? 1 : 0
      if (lift === target) continue
      const step = reducedMotion ? 1 : dt / LIFT_S
      const next = clamp01(lift + (target ? step : -step))
      if (next === 0) state.lifts.delete(i)
      else state.lifts.set(i, next)
      place(i)
    }

    if (moved) gl.shadowMap.needsUpdate = true

    const blending = state.blendTime < COLOR_BLEND_S
    if (blending) {
      state.blendTime = Math.min(COLOR_BLEND_S, state.blendTime + dt)
      const t = state.blendTime / COLOR_BLEND_S
      for (let i = 0; i < state.current.length; i++) {
        state.current[i] = state.from[i] + (state.to[i] - state.from[i]) * t
      }
      showPaint()
    }

    for (const [outline, index] of [
      [hoverOutline.current, hovered],
      [selectOutline.current, selected],
    ] as const) {
      if (!outline || index === null) continue
      const { x, y, z, angle } = buildings[index]
      outline.position.set(x, y + (state.lifts.get(index) ?? 0) * LIFT_HEIGHT, z)
      outline.rotation.y = angle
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
      {meshes.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} dispose={null} />
      ))}
      {/* Nothing to see: it receives the mouse for all buildings, whichever mesh they're in. */}
      <mesh
        visible={false}
        raycast={function (this: InstancedMesh, raycaster, hits) {
          const hit = pickBuilding(raycaster.ray, buildings)
          if (!hit) return
          const point = raycaster.ray.at(hit.distance, raycaster.ray.origin.clone())
          hits.push({ distance: hit.distance, point, object: this, instanceId: hit.index })
        }}
        onPointerMove={handleMove}
        onPointerOut={() => onHover(null)}
        onClick={handleClick}
      />
      {selected !== null && <Outline ref={selectOutline} building={buildings[selected]} />}
      {hovered !== null && hovered !== selected && (
        <Outline ref={hoverOutline} building={buildings[hovered]} />
      )}
    </>
  )
}

function createMeshes(buildings: Building[]) {
  const meshOf: InstancedMesh[] = []
  const slotOf: number[] = []
  const meshes = KIND_IDS.flatMap((kind) => {
    const members = buildings.flatMap((building, i) => (building.kind === kind ? [i] : []))
    if (members.length === 0) return []
    const geometry = MODELS[kind].clone()
    const roofs = new Float32Array(members.length * 4) // roof color, and a number to vary windows
    const color = new Color()
    members.forEach((i, slot) => {
      color.set(buildings[i].roofColor).toArray(roofs, slot * 4)
      roofs[slot * 4 + 3] = (hashText(buildings[i].file.path) % 1000) / 1000
    })
    geometry.setAttribute('roofPaint', new InstancedBufferAttribute(roofs, 4))
    geometry.setAttribute(
      'paint',
      new InstancedBufferAttribute(new Float32Array(members.length * 4), 4),
    )
    const mesh = new InstancedMesh(geometry, createBuildingMaterial(kind), members.length)
    mesh.customDepthMaterial = depthMaterial
    mesh.castShadow = true
    mesh.receiveShadow = true
    mesh.frustumCulled = false
    mesh.raycast = () => undefined
    members.forEach((i, slot) => {
      meshOf[i] = mesh
      slotOf[i] = slot
    })
    return [mesh]
  })
  return { meshes, meshOf, slotOf }
}

function disposeMesh(mesh: InstancedMesh) {
  mesh.geometry.dispose()
  ;(mesh.material as { dispose: () => void }).dispose()
  mesh.dispose()
}

/** Neighborhoods start one after another, and all finish by RISE_S. */
function riseProgress(time: number, building: Building, districtCount: number): number {
  const order = districtCount > 1 ? building.district / (districtCount - 1) : 0
  return easeOut(clamp01((time - order * (RISE_S - RISE_ONE_S)) / RISE_ONE_S))
}

function Outline({ ref, building }: { ref: React.Ref<Group>; building: Building }) {
  const points = useMemo(() => buildingEdges(building), [building])
  const line = useRef<ComponentRef<typeof Line>>(null!)
  useFrame(() => line.current.material.color.copy(daylight.night.value < 0.5 ? inkColor : paperColor))
  return (
    <group ref={ref}>
      <Line ref={line} points={points} segments lineWidth={2} color={colors.ink} />
    </group>
  )
}
