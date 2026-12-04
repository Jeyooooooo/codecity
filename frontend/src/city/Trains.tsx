import { useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { BoxGeometry, Object3D, Vector3, type InstancedMesh, type IUniform } from 'three'
import { train } from '../theme'
import type { CityLayout } from './layout'
import { assemble, fromSide, type Part } from './parts'
import { destinationAt, pointOn, type Line } from './railway'

// All sizes are relative to the width of the track.
const CAR_LENGTH = 2.5
const CAR_DISTANCE = 2.75
const AXLE = 0.85 // from the middle of a car to its wheels
const CARS = 5 // including the engine
const SPEED = 2.8 // per second

const block = (length: number, height: number, width: number, x: number, y: number) =>
  new BoxGeometry(length, height, width).translate(x, y, 0)

const wheels: Part = [train.wheels, block(CAR_LENGTH * 0.86, 0.2, 0.5, 0, 0.14)]
const windowAt = (x: number): Part => [train.window, block(0.48, 0.24, 0.8, x, 0.68)]

const carModel = assemble([
  wheels,
  [train.body, block(CAR_LENGTH, 0.72, 0.76, 0, 0.56)],
  [train.roof, block(CAR_LENGTH * 0.96, 0.1, 0.62, 0, 0.95)],
  ...[-0.75, 0, 0.75].map(windowAt),
])

/** The engine has a sloping front with a large window. It points to +x. */
const engineModel = assemble([
  wheels,
  [
    train.engine,
    fromSide(
      [
        [-1.25, 0.2],
        [1.3, 0.2],
        [1.36, 0.46],
        [1.14, 0.64],
        [0.8, 0.92],
        [-1.25, 0.92],
      ],
      0.76,
    ),
  ],
  [
    train.window,
    fromSide(
      [
        [1.08, 0.68],
        [1.16, 0.7],
        [0.86, 0.96],
        [0.8, 0.9],
      ],
      0.6,
    ),
  ],
  [train.roof, block(1.95, 0.1, 0.62, -0.25, 0.95)],
  [train.body, block(1.3, 0.14, 0.78, -0.58, 0.5)],
  windowAt(0.45),
])

interface TrainsProps {
  layout: CityLayout
  time: IUniform<number>
  /** Show above each train which folder it's going to. */
  hasSigns: boolean
}

/** One train on each line. */
export function Trains({ layout, time, hasSigns }: TrainsProps) {
  const engines = useRef<InstancedMesh>(null!)
  const cars = useRef<InstancedMesh>(null!)
  const { lines, width } = layout.railway
  const carCounts = useMemo(
    () =>
      lines.map(({ freeLength }) => {
        const fitting = Math.floor((freeLength / width - 1) / CAR_DISTANCE)
        return Math.min(CARS, Math.max(2, fitting))
      }),
    [lines, width],
  )

  useFrame(() => {
    let carIndex = 0
    lines.forEach((line, i) => {
      for (let car = 0; car < carCounts[i]; car++) {
        const middle = (time.value * SPEED - car * CAR_DISTANCE) * width
        const [frontX, frontY, frontZ] = pointOn(line, middle + AXLE * width)
        const [backX, backY, backZ] = pointOn(line, middle - AXLE * width)
        pose.position.set((frontX + backX) / 2, (frontY + backY) / 2, (frontZ + backZ) / 2)
        pose.position.y += width * 0.05 + 0.016 // on the rails
        pose.rotation.y = Math.atan2(backZ - frontZ, frontX - backX)
        pose.rotation.z = Math.atan2(frontY - backY, AXLE * 2 * width)
        pose.scale.setScalar(width)
        pose.updateMatrix()
        if (car === 0) engines.current.setMatrixAt(i, pose.matrix)
        else cars.current.setMatrixAt(carIndex++, pose.matrix)
      }
    })
    engines.current.instanceMatrix.needsUpdate = true
    cars.current.instanceMatrix.needsUpdate = true
  })

  const shared = {
    frustumCulled: false,
    receiveShadow: true,
    raycast: () => undefined,
    dispose: null,
  }
  return (
    <>
      <instancedMesh ref={engines} args={[engineModel, undefined, lines.length]} {...shared}>
        <meshStandardMaterial vertexColors roughness={1} />
      </instancedMesh>
      <instancedMesh
        ref={cars}
        args={[carModel, undefined, carCounts.reduce((sum, count) => sum + count - 1, 0)]}
        {...shared}
      >
        <meshStandardMaterial vertexColors roughness={1} />
      </instancedMesh>
      {hasSigns && <TrainSigns lines={lines} width={width} time={time} />}
    </>
  )
}

const pose = new Object3D()
pose.rotation.order = 'YZX' // turn first, then go up or down

const MIN_TRACK_PX = 3.5 // Trains that look smaller have no sign, because it would hide them.
const SIGN_CLASSES =
  'absolute top-0 left-0 rounded-full bg-train px-2.5 pt-1 pb-0.5 text-note leading-none font-bold whitespace-nowrap text-ink'

/** Signs above the trains. Like the names of the neighborhoods, they're plain page elements. */
function TrainSigns({ lines, width, time }: { lines: Line[]; width: number; time: IUniform<number> }) {
  const gl = useThree((state) => state.gl)
  const signs = useRef<HTMLElement[]>([])

  useLayoutEffect(() => {
    const layer = document.createElement('div')
    layer.setAttribute('aria-hidden', 'true')
    layer.className = 'pointer-events-none absolute inset-0 z-1 overflow-hidden'
    signs.current = lines.map(() => {
      const sign = document.createElement('span')
      sign.className = SIGN_CLASSES
      return layer.appendChild(sign)
    })
    gl.domElement.parentElement!.append(layer)
    return () => layer.remove()
  }, [gl, lines])

  useFrame(({ camera, size }) => {
    lines.forEach((line, i) => {
      const sign = signs.current[i]
      const distance = time.value * SPEED * width
      const [x, y, z] = pointOn(line, distance)
      spot.set(x, y + width * 1.2, z)
      const pixelsPerUnit = (size.height * camera.projectionMatrix.elements[5]) / 2
      const trackPx = (width * pixelsPerUnit) / camera.position.distanceTo(spot)
      spot.project(camera)
      sign.hidden = trackPx < MIN_TRACK_PX || spot.z > 1 // or behind the viewer
      if (sign.hidden) return
      const name = destinationAt(line, distance).split('/').pop()!
      if (sign.textContent !== name) sign.textContent = name
      const [left, top] = [((spot.x + 1) / 2) * size.width, ((1 - spot.y) / 2) * size.height]
      sign.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px) translate(-50%, calc(-100% - 4px))`
    })
  })
  return null
}

const spot = new Vector3()
