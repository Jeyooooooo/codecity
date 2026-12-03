import { Html } from '@react-three/drei'
import { Vector3, type Camera, type Object3D } from 'three'
import type { Building } from './layout'

const EDGE_SPACE = { side: 165, top: 80 } // keeps the label inside the window, in pixels

function positionInsideWindow(
  object: Object3D,
  camera: Camera,
  size: { width: number; height: number },
): [number, number] {
  const point = new Vector3().setFromMatrixPosition(object.matrixWorld).project(camera)
  const x = ((point.x + 1) / 2) * size.width
  const y = ((1 - point.y) / 2) * size.height
  return [
    Math.min(size.width - EDGE_SPACE.side, Math.max(EDGE_SPACE.side, x)),
    Math.max(EDGE_SPACE.top, y),
  ]
}

const count = (value: number, noun: string) =>
  `${value.toLocaleString('en')} ${noun}${value === 1 ? '' : 's'}`

interface HoverLabelProps {
  building: Building
  /** The selected building has a pin on its roof, so its label moves to the side. */
  hasPin: boolean
  /** Shown only in the language layer, so nobody has to identify a language by color alone. */
  showLanguage: boolean
}

export function HoverLabel({ building, hasPin, showLanguage }: HoverLabelProps) {
  const { file } = building
  return (
    <Html
      position={[building.x, building.y + building.height, building.z]}
      calculatePosition={positionInsideWindow}
      zIndexRange={[10, 0]}
      style={{ pointerEvents: 'none' }}
    >
      <div
        className={`w-max max-w-80 -translate-y-[calc(100%+1rem)] rounded border border-survey bg-plan-deep px-2.5 py-1.5 text-note text-model ${hasPin ? 'translate-x-5' : '-translate-x-1/2'}`}
      >
        <p className="truncate font-mono">{file.name}</p>
        <p className="flex gap-3 text-survey tabular-nums">
          <span>{count(file.lines, 'line')}</span>
          <span>{count(file.changes, 'change')}</span>
          {showLanguage && <span>{file.language}</span>}
        </p>
      </div>
    </Html>
  )
}
