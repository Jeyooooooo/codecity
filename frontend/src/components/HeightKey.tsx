import { KINDS } from '../city/kinds'
import type { HeightScale } from '../city/layout'
import { formatCount, formatNumber } from '../format'

const DRAWING_PX = 52

/**
 * The height scale, drawn as towers. Height follows the square root of the line count, so two
 * examples say more than a single number: the second has a quarter of the lines and half the height.
 */
export function HeightKey({ scale }: { scale: HeightScale }) {
  const tall = roundDown(scale.linesAt(scale.maxFloors))
  const examples = [tall, tall / 4].filter((lines) => lines >= scale.linesPerFloor)
  const tallest = Math.sqrt(tall / scale.linesPerFloor)
  return (
    <div className="flex items-end gap-4 text-note tabular-nums">
      <HeightText scale={scale} />
      <ul aria-label="Examples" className="ml-auto flex items-end gap-4">
        {examples.map((lines) => (
          <li key={lines} className="flex items-end gap-1.5 leading-none">
            <Tower height={(Math.sqrt(lines / scale.linesPerFloor) / tallest) * DRAWING_PX} />
            {formatNumber(lines)}
            <span className="sr-only"> lines</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Tower({ height }: { height: number }) {
  const { walls, glass } = KINDS.code
  const floors = Math.floor((height - 3) / 6)
  return (
    <svg width="18" height={height} aria-hidden>
      <rect width="18" height="100%" fill={walls[0]} />
      {Array.from({ length: floors }, (_, floor) => (
        <path key={floor} d={`M3 ${3 + floor * 6}h5v3H3zm7 0h5v3h-5z`} fill={glass} />
      ))}
    </svg>
  )
}

export function HeightText({ scale }: { scale: HeightScale }) {
  return <p className="leading-tight">1 floor = {formatCount(scale.linesPerFloor, 'line')}</p>
}

/** The largest of 100, 200, 400, 1,000, ... that isn't above the value. All can be divided by 4. */
function roundDown(value: number): number {
  const power = 10 ** Math.floor(Math.log10(Math.max(1, value)))
  return [4, 2, 1].find((step) => step * power <= value)! * power
}
