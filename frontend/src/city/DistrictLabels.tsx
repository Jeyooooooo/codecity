import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { MathUtils, Vector3, type PerspectiveCamera } from 'three'
import type { District } from './layout'

const MAX_LABELS = 22
const MIN_RADIUS_PX = 42 // smaller neighborhoods stay unnamed

/** Small road signs: filled for top-level folders, white for the folders inside them. */
const SIGNS = {
  main: {
    className: 'border-paper bg-sign px-3 pt-1.5 pb-1 text-body text-paper',
    letterPx: 9.5,
    paddingPx: 14,
    heightPx: 32,
  },
  nested: {
    className: 'border-sign bg-paper px-2 pt-1 pb-0.5 text-note text-ink',
    letterPx: 8.2,
    paddingPx: 10,
    heightPx: 25,
  },
}
const SHARED_CLASSES =
  'absolute top-0 left-0 rounded border-2 leading-none font-bold whitespace-nowrap'

/**
 * Folder names, as on a map: the largest neighborhoods first, and none on top of another. They're
 * plain page elements, because text in the page stays sharp and always faces the viewer.
 */
export function DistrictLabels({ districts }: { districts: District[] }) {
  const gl = useThree((state) => state.gl)
  const labels = useRef<HTMLElement[]>([])
  const lastView = useRef('')

  useEffect(() => {
    const layer = document.createElement('div')
    layer.setAttribute('aria-hidden', 'true')
    layer.className = 'pointer-events-none absolute inset-0 overflow-hidden'
    labels.current = Array.from({ length: MAX_LABELS }, () => {
      const label = document.createElement('span')
      label.hidden = true
      return layer.appendChild(label)
    })
    gl.domElement.parentElement!.append(layer)
    lastView.current = ''
    return () => layer.remove()
  }, [gl, districts])

  useFrame((state) => {
    const camera = state.camera as PerspectiveCamera
    const view = [...camera.matrixWorld.elements, ...camera.projectionMatrix.elements].join()
    if (view === lastView.current) return
    lastView.current = view
    const chosen = chooseLabels(districts, camera, state.size)
    labels.current.forEach((label, i) => {
      label.hidden = !chosen[i]
      if (!chosen[i]) return
      const { name, sign, x, y } = chosen[i]
      label.className = `${SHARED_CLASSES} ${sign.className}`
      if (label.textContent !== name) label.textContent = name
      label.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`
    })
  })
  return null
}

interface PlacedLabel {
  name: string
  sign: (typeof SIGNS)[keyof typeof SIGNS]
  x: number
  y: number
  halfWidth: number
}

const point = new Vector3()

function chooseLabels(
  districts: District[],
  camera: PerspectiveCamera,
  { width, height }: { width: number; height: number },
): PlacedLabel[] {
  const pixelsPerUnit = height / (2 * Math.tan(MathUtils.degToRad(camera.fov / 2)))
  const placed: PlacedLabel[] = []
  const candidates = districts
    .slice(1) // the repository has its own sign
    .map((district) => {
      const { x, y, z, radius } = district
      const distance = camera.position.distanceTo(point.set(x, y, z))
      return { district, radiusPx: (radius * pixelsPerUnit) / distance }
    })
    .filter(({ radiusPx }) => radiusPx >= MIN_RADIUS_PX)
    .sort((a, b) => b.radiusPx - a.radiusPx)

  for (const { district, radiusPx } of candidates) {
    const sign = district.depth === 1 ? SIGNS.main : SIGNS.nested
    const halfWidth = (district.name.length * sign.letterPx) / 2 + sign.paddingPx
    if (halfWidth > radiusPx * 1.3) continue
    // At the edge nearest to the viewer, where no building of the neighborhood is in the way
    const toViewerX = camera.position.x - district.x
    const toViewerZ = camera.position.z - district.z
    const reach = district.radius / Math.hypot(toViewerX, toViewerZ)
    point.set(district.x + toViewerX * reach, district.y, district.z + toViewerZ * reach)
    point.project(camera)
    if (point.z > 1) continue // behind the viewer
    const x = ((point.x + 1) / 2) * width
    const y = ((1 - point.y) / 2) * height
    const halfHeight = sign.heightPx / 2
    if (x < halfWidth || x > width - halfWidth || y < halfHeight || y > height - halfHeight) continue
    const isFree = placed.every(
      (other) =>
        Math.abs(other.x - x) > other.halfWidth + halfWidth ||
        Math.abs(other.y - y) > (other.sign.heightPx + sign.heightPx) / 2 + 2,
    )
    if (isFree) placed.push({ name: district.name, sign, x, y, halfWidth })
    if (placed.length === MAX_LABELS) break
  }
  return placed
}
