import { LAYERS, type LayerId, type Legend } from '../city/colorModes'

interface LayerRailProps {
  active: LayerId
  legend: Legend
  onChange: (layer: LayerId) => void
}

/** The map layers. They're native radio buttons, so arrow keys and screen readers just work. */
export function LayerRail({ active, legend, onChange }: LayerRailProps) {
  return (
    <section
      aria-label="Map layers"
      className="rounded border border-survey bg-plan-deep text-model max-lg:w-full lg:w-60 lg:overflow-y-auto"
    >
      <h2 className="px-4 pt-3 text-lead font-semibold font-stretch-expanded max-lg:hidden">
        Layers
      </h2>
      <fieldset className="flex min-w-0 overflow-x-auto p-2 lg:flex-col">
        <legend className="sr-only">Color buildings by</legend>
        {LAYERS.map(({ id, label }) => (
          <label
            key={id}
            className="group relative flex shrink-0 cursor-pointer items-center gap-2.5 rounded px-2 py-1.5 text-survey hover:text-model has-checked:text-model has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-flag"
          >
            <input
              type="radio"
              name="layer"
              value={id}
              checked={id === active}
              onChange={() => onChange(id)}
              className="sr-only"
            />
            <span
              aria-hidden
              className="size-3 border border-survey group-has-checked:border-flag group-has-checked:bg-flag"
            />
            {label}
          </label>
        ))}
      </fieldset>
      <LegendPanel legend={legend} />
    </section>
  )
}

function LegendPanel({ legend }: { legend: Legend }) {
  return (
    <div
      aria-live="polite"
      className="border-t border-survey/40 px-4 py-3 text-note max-lg:px-3 max-lg:py-2"
    >
      <p className="text-survey">{legend.description}</p>
      {legend.ramp && (
        <div className="mt-2.5">
          <div
            className="h-3 border border-survey/60"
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
        <ul className="mt-2.5 flex gap-x-4 gap-y-1 max-lg:flex-wrap lg:flex-col">
          {legend.swatches.map(({ label, color }) => (
            <li key={label} className="flex items-center gap-2.5">
              <span
                aria-hidden
                className="size-3 border border-survey/60"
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
