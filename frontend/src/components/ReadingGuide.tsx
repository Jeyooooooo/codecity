import { interpolateCividis } from 'd3-scale-chromatic'
import type { CSSProperties, ReactNode } from 'react'
import { KIND_IDS } from '../city/kinds'
import { whenSeen } from '../motion'
import { KindIcon } from './KindIcon'
import { PageLink } from './PageLink'
import { textLink } from './styles'

const RAMP = [0, 0.25, 0.5, 0.75, 1].map(interpolateCividis).join(', ')

/** The three things a city shows, each with a small drawing. */
export function ReadingGuide() {
  return (
    <>
      <h2 className="text-display leading-tight font-black max-lg:text-title">How to read a city</h2>
      <div className="mt-8 grid gap-x-16 gap-y-10 lg:grid-cols-3">
        <Point
          title="Height is length"
          drawing={['h-24 w-20', 'h-16 w-14', 'h-9 w-8'].map((size, i) => (
            <div key={size} className="rise-in" style={{ '--order': i } as CSSProperties}>
              <KindIcon kind="code" className={size} />
            </div>
          ))}
        >
          The taller the building, the more lines the file has. A floor stands for a fixed number of
          lines, which the map key tells you.
        </Point>
        <Point
          title="Shape is purpose"
          drawing={KIND_IDS.map((kind, i) => (
            <div key={kind} className="rise-in" style={{ '--order': i } as CSSProperties}>
              <KindIcon kind={kind} className="h-16 w-14" />
            </div>
          ))}
        >
          Code stands in glass towers, tests in brick workshops, docs in houses, and config and data
          in round tanks. Each folder is a neighborhood with its own sign, and trains visit them in the
          order of the file list.
        </Point>
        <Point
          title="Color is your choice"
          drawing={
            <div className="w-full max-w-80 text-note font-semibold">
              <div
                className="h-9 wipe-in rounded-full"
                style={{ background: `linear-gradient(to right, ${RAMP})` }}
              />
              <div className="mt-1.5 flex justify-between">
                <span>Rarely changed</span>
                <span>Often changed</span>
              </div>
            </div>
          }
        >
          Color the buildings by changes, age, language, or contributors. Tall buildings that change
          often are hotspots, and worth a look first.
        </Point>
      </div>
      <p className="mt-10">
        <PageLink to="/about#metrics" className={textLink}>
          What the metrics mean
        </PageLink>
      </p>
    </>
  )
}

interface PointProps {
  title: string
  drawing: ReactNode
  children: ReactNode
}

const Point = ({ title, drawing, children }: PointProps) => (
  <div>
    <div aria-hidden {...whenSeen} className="flex h-24 items-end gap-3">
      {drawing}
    </div>
    <h3 className="mt-5 text-lead font-extrabold">{title}</h3>
    <p className="mt-1 max-w-104">{children}</p>
  </div>
)
