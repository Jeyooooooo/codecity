import type { HeightScale } from '../city/layout'
import { formatCount, formatNumber } from '../format'

const STEPS = [1, 2, 5, 10, 20]
const MAX_SEGMENTS = 5

/**
 * The height scale. Height follows the square root of the line count, so the bar marks several
 * heights with the lines they stand for instead of leaving the reader to multiply.
 */
export function ScaleBar({ scale }: { scale: HeightScale }) {
  const step = STEPS.find((size) => scale.maxStoreys / size <= MAX_SEGMENTS) ?? 50
  const segments = Math.max(1, Math.ceil(scale.maxStoreys / step))
  const marks = Array.from({ length: segments + 1 }, (_, i) => i * step)
  return (
    <div className="rounded border border-survey bg-plan-deep px-4 py-3 text-note tabular-nums">
      <ScaleText scale={scale} />
      <div aria-hidden className="mt-2 max-lg:hidden">
        <Labels values={marks.map(formatNumber)} />
        <div className="flex h-2 border border-survey">
          {marks.slice(1).map((mark, i) => (
            <span key={mark} className={`flex-1 ${i % 2 ? 'bg-plan-deep' : 'bg-model'}`} />
          ))}
        </div>
        <Labels values={marks.map((storeys) => shortNumber(scale.linesAt(storeys)))} />
        <p className="flex justify-between text-survey">
          <span>Storeys above, lines below</span>
        </p>
      </div>
    </div>
  )
}

export function ScaleText({ scale }: { scale: HeightScale }) {
  return <p>1 storey = {formatCount(scale.linesPerStorey, 'line')}</p>
}

const shortNumber = (value: number) =>
  value.toLocaleString('en', { notation: 'compact', maximumFractionDigits: 1 })

function Labels({ values }: { values: string[] }) {
  const last = values.length - 1
  return (
    <div className="relative h-5">
      {values.map((value, i) => (
        <span
          key={i}
          className="absolute"
          // Centered on its mark, except that the outer two stay inside the bar
          style={{
            left: `${(i / last) * 100}%`,
            translate: i === 0 ? '0' : i === last ? '-100%' : '-50%',
          }}
        >
          {value}
        </span>
      ))}
    </div>
  )
}
