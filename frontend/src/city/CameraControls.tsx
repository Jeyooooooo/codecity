import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useRef, type ComponentRef } from 'react'
import { MathUtils, Spherical, Vector3, type PerspectiveCamera } from 'three'
import { coastAngle } from './coast'
import type { Building, CityLayout } from './layout'

export const FIELD_OF_VIEW = 30 // a long lens keeps verticals nearly parallel, like a model photo

const START_DIRECTION = new Vector3(0.35, 0.86, 1).normalize() // from the center to the camera
const START_MARGIN = 1.06
const MAX_POLAR_ANGLE = MathUtils.degToRad(84) // stops just above the ground

const GLIDE_S = 0.9
const GLIDE_MIN_DISTANCE = 18
// Looking down at this range of angles keeps taller neighbors from hiding the building.
const GLIDE_POLAR_ANGLES = [MathUtils.degToRad(32), MathUtils.degToRad(50)] as const

const ROTATION_SPEED = MathUtils.degToRad(4) // per second
const INSET_SLIDE_S = 0.12 // the remaining distance shrinks to about a third in this time
const MAX_FRAME_S = 0.05 // see Buildings.tsx

/** Pixels at each side of the window that panels cover. The city is centered in the rest. */
export interface Insets {
  top: number
  right: number
  bottom: number
  left: number
}

export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 }

interface CameraControlsProps {
  layout: CityLayout
  reducedMotion: boolean
  insets: Insets
  /** The camera glides to this building. Pass a new object to glide to the same one again. */
  glideTo: { building: Building } | null
  /** Turn slowly around the city. */
  rotating: boolean
  /** On pages that scroll, the wheel and vertical swipes must keep scrolling the page. */
  pageScrolls: boolean
}

interface Glide {
  time: number
  fromTarget: Vector3
  toTarget: Vector3
  fromOffset: Vector3
  toOffset: Vector3
}

/** Orbit, zoom, and pan, limited so the city can't be lost or seen from below. */
export function CameraControls({
  layout,
  reducedMotion,
  insets,
  glideTo,
  rotating,
  pageScrolls,
}: CameraControlsProps) {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null!)
  const camera = useThree((state) => state.camera) as PerspectiveCamera
  const size = useThree((state) => state.size)
  const invalidate = useThree((state) => state.invalidate)
  const startDistance = useStartDistance(layout, insets)
  const glide = useRef<Glide | null>(null)
  const shownInsets = useRef(insets)
  const hasMoved = useRef(false) // by the user, or to a building

  useLayoutEffect(() => {
    camera.position.copy(START_DIRECTION).multiplyScalar(startDistance)
    camera.near = startDistance / 200
    camera.far = startDistance * 10
    camera.updateProjectionMatrix()
    controls.current.target.set(0, 0, 0)
    controls.current.update()
  }, [camera, startDistance])

  useLayoutEffect(() => {
    centerBetweenPanels(camera, size, shownInsets.current)
    invalidate()
  }, [camera, size, insets, invalidate])

  // Show the whole island again when a panel opens or closes, unless the user chose another view.
  const fittedInsets = useRef(insets)
  useEffect(() => {
    if (fittedInsets.current === insets) return
    fittedInsets.current = insets
    if (hasMoved.current || rotating || pageScrolls) return
    const { target } = controls.current
    glide.current = {
      time: reducedMotion ? GLIDE_S : 0,
      fromTarget: target.clone(),
      toTarget: new Vector3(),
      fromOffset: camera.position.clone().sub(target),
      toOffset: START_DIRECTION.clone().multiplyScalar(fitDistance(layout, insets, size)),
    }
    invalidate()
  }, [insets])

  useEffect(() => {
    if (!glideTo) return
    hasMoved.current = true
    const { target } = controls.current
    const { building } = glideTo
    glide.current = {
      time: reducedMotion ? GLIDE_S : 0,
      fromTarget: target.clone(),
      toTarget: new Vector3(building.x, 0, building.z),
      fromOffset: camera.position.clone().sub(target),
      toOffset: viewOf(building, camera, target, startDistance),
    }
    invalidate()
    // Only a new request starts a glide, not a change in the other values.
  }, [glideTo])

  useFrame((_, frameTime) => {
    const dt = Math.min(frameTime, MAX_FRAME_S)

    const move = glide.current
    if (move) {
      move.time += dt
      const t = MathUtils.smoothstep(move.time, 0, GLIDE_S)
      controls.current.target.lerpVectors(move.fromTarget, move.toTarget, t)
      camera.position.lerpVectors(move.fromOffset, move.toOffset, t).add(controls.current.target)
      controls.current.update()
      if (move.time >= GLIDE_S) glide.current = null
      invalidate()
    } else if (rotating) {
      const { target } = controls.current
      camera.position.sub(target).applyAxisAngle(camera.up, ROTATION_SPEED * dt).add(target)
      controls.current.update()
      invalidate()
    }

    if (!sameInsets(shownInsets.current, insets)) {
      shownInsets.current = stepInsets(
        shownInsets.current,
        insets,
        reducedMotion ? 1 : dt / INSET_SLIDE_S,
      )
      centerBetweenPanels(camera, size, shownInsets.current)
      invalidate()
    }
  })

  const keepTargetInCity = () => {
    const { target } = controls.current
    const before = target.clone()
    target.y = 0
    target.clampLength(0, layout.radius)
    camera.position.add(target).sub(before) // move together, so the view doesn't turn
  }

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping={!reducedMotion}
      dampingFactor={0.12}
      enableZoom={!pageScrolls}
      enablePan={!pageScrolls}
      screenSpacePanning={false}
      zoomToCursor
      maxPolarAngle={MAX_POLAR_ANGLE}
      minDistance={Math.min(5, startDistance / 2)}
      maxDistance={startDistance * 2.6}
      onStart={() => {
        glide.current = null // the user takes over
        hasMoved.current = true
      }}
      onChange={keepTargetInCity}
    />
  )
}

/** Where to look at a building from: close enough to see it, keeping the current direction. */
function viewOf(
  building: Building,
  camera: PerspectiveCamera,
  target: Vector3,
  startDistance: number,
): Vector3 {
  const view = new Spherical().setFromVector3(camera.position.clone().sub(target))
  view.phi = MathUtils.clamp(view.phi, ...GLIDE_POLAR_ANGLES)
  const roof = building.y + building.height + building.roof
  const narrowScreen = Math.max(1, 0.9 / camera.aspect)
  view.radius = Math.min(startDistance, Math.max(GLIDE_MIN_DISTANCE, roof * 7) * narrowScreen)
  return new Vector3().setFromSpherical(view)
}

const SIDES = ['top', 'right', 'bottom', 'left'] as const

const sameInsets = (a: Insets, b: Insets) => SIDES.every((side) => a[side] === b[side])

/** Move every side toward its goal, by a share of the rest, so it slows down at the end. */
function stepInsets(from: Insets, to: Insets, share: number): Insets {
  const next = { ...from }
  for (const side of SIDES) {
    const rest = to[side] - from[side]
    next[side] = Math.abs(rest) <= 1 ? to[side] : from[side] + rest * Math.min(1, share)
  }
  return next
}

function centerBetweenPanels(
  camera: PerspectiveCamera,
  { width, height }: { width: number; height: number },
  { top, right, bottom, left }: Insets,
) {
  camera.setViewOffset(width, height, (right - left) / 2, (bottom - top) / 2, width, height)
}

/** The distance from which the whole city fits between the panels, fixed when a city opens. */
export function useStartDistance(layout: CityLayout, insets: Insets): number {
  const size = useThree((state) => state.size)
  const distance = useRef<number>(null)
  distance.current ??= fitDistance(layout, insets, size)
  return distance.current
}

function fitDistance(
  layout: CityLayout,
  insets: Insets,
  { width, height }: { width: number; height: number },
): number {
  const freeWidth = Math.max(0.2, (width - insets.left - insets.right) / width)
  const freeHeight = Math.max(0.2, (height - insets.top - insets.bottom) / height)
  const tan = Math.tan(MathUtils.degToRad(FIELD_OF_VIEW / 2))
  const tanX = (tan * freeWidth * width) / height
  const tanY = tan * freeHeight
  const right = new Vector3(0, 1, 0).cross(START_DIRECTION).normalize()
  const up = START_DIRECTION.clone().cross(right)

  let distance = 0
  layout.coast.forEach((shore, i) => {
    const angle = coastAngle(i)
    // The tallest buildings stand in the middle, so the height only matters there.
    for (const [radius, y] of [
      [shore * 1.02 + 1, 0],
      [shore * 0.7, layout.maxHeight],
    ]) {
      const point = new Vector3(Math.sin(angle) * radius, y, Math.cos(angle) * radius)
      const sideways = Math.max(Math.abs(point.dot(right)) / tanX, Math.abs(point.dot(up)) / tanY)
      distance = Math.max(distance, sideways + point.dot(START_DIRECTION))
    }
  })
  return distance * START_MARGIN
}
