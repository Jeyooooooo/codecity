import { LAYERS, type LayerId, type Legend } from '../city/colorModes'
import { KINDS } from '../city/kinds'
import type { HeightScale } from '../city/layout'
import { formatNumber } from '../format'
import { HeightKey } from './HeightKey'
import { KindIcon } from './KindIcon'

interface MapKeyProps {
  active: LayerId
  legend: Legend
  onChange: (layer: LayerId) => void
  scale: HeightScale
}

/** What colors and heights mean, and the choice of what the colors show. */
export function MapKey({ active, legend, onChange, scale }: MapKeyProps) {
  return (
    <section
      aria-label="Map key"
      className="min-h-0 rounded-panel bg-paper p-5 max-lg:contents lg:overflow-y-auto"
    >
      <LayerPicker active={active} onChange={onChange} />
      <div
        aria-live="polite"
        className="max-lg:w-fit max-lg:max-w-full max-lg:rounded max-lg:bg-paper max-lg:px-3.5 max-lg:py-2.5 lg:mt-4"
      >
        <LegendView legend={legend} />
      </div>
      <div className="mt-5 max-lg:hidden">
        <HeightKey scale={scale} />
      </div>
    </section>
  )
}

/** Native radio buttons, so arrow keys and screen readers just work. */
function LayerPicker({ active, onChange }: Pick<MapKeyProps, 'active' | 'onChange'>) {
  return (
    <fieldset className="min-w-0 max-lg:-mx-3 max-lg:overflow-x-auto max-lg:px-3 max-lg:py-1 max-lg:[scrollbar-width:none]">
      <legend className="mb-2 text-lead font-bold max-lg:sr-only">Color buildings by</legend>
      <div className="flex gap-1.5 lg:flex-wrap">
        {LAYERS.map(({ id, label }) => (
          <label
            key={id}
            className="pressable relative shrink-0 cursor-pointer rounded-full bg-paper px-3.5 pt-2 pb-1.5 leading-tight font-semibold hover:bg-mist has-checked:bg-ink has-checked:text-paper has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-pin lg:bg-mist lg:hover:bg-sea"
          >
            <input
              type="radio"
              name="layer"
              value={id}
              checked={id === active}
              onChange={() => onChange(id)}
              className="sr-only"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function LegendView({ legend }: { legend: Legend }) {
  return (
    <div className="text-note">
      <p className="text-moss">{legend.description}</p>
      {legend.kinds && (
        <ul className="mt-2.5 grid gap-x-4 gap-y-2 max-lg:mt-1.5 max-lg:flex max-lg:flex-wrap max-lg:gap-y-1 lg:grid-cols-2">
          {legend.kinds.map(({ kind, files }) => (
            <li key={kind} className="flex items-end gap-2 leading-tight">
              <KindIcon kind={kind} className="h-7 w-6 max-lg:h-4 max-lg:w-3.5" />
              <span>
                <span className="font-semibold">{KINDS[kind].label}</span>
                <span className="block text-moss tabular-nums max-lg:hidden">
                  {formatNumber(files)} {KINDS[kind].building}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {legend.ramp && (
        <div className="mt-2.5 max-lg:mt-1.5 max-lg:w-72">
          <div
            className="h-3 rounded-full"
            style={{ background: `linear-gradient(to right, ${legend.ramp.colors.join(', ')})` }}
          />
          <div className="relative mt-1 h-5 tabular-nums">
            {legend.ramp.ticks.map(({ position, label }) => (
              <span
                key={position}
                className="absolute whitespace-nowrap"
                // Shifting by the same share keeps the end labels inside the ramp.
                style={{ left: `${position * 100}%`, translate: `${-position * 100}%` }}
              >
                {label}
              </span>
            ))}
          </div>
        </div>
      )}
      {legend.swatches && (
        <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 max-lg:mt-1.5">
          {legend.swatches.map(({ label, color }) => (
            <li key={label} className="flex items-center gap-1.5">
              <span
                aria-hidden
                className="size-3.5 rounded-full border border-ink/30"
                style={{ background: color }}
              />
              {label}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
