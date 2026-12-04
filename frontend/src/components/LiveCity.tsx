import { useEffect, useMemo, useRef, useState } from 'react'
import type { Insets } from '../city/CameraControls'
import { CityScene } from '../city/CityScene'
import { createLayer } from '../city/colorModes'
import { buildCityLayout } from '../city/layout'
import type { Analysis } from '../types/analysis'
import { TimeControl } from './TimeControl'

const INTERACTIONS = ['pointerdown', 'wheel', 'keydown', 'touchstart'] as const

/** The model on the home page. It turns slowly until the visitor does anything. */
export default function LiveCity({ analysis, insets }: { analysis: Analysis; insets: Insets }) {
  const frame = useRef<HTMLDivElement>(null!)
  const [touched, setTouched] = useState(false)
  const [visible, setVisible] = useState(true)

  const layout = useMemo(() => buildCityLayout(analysis.tree), [analysis])
  const layer = useMemo(
    () =>
      createLayer(
        'purpose',
        analysis,
        layout.buildings.map((building) => building.file),
      ),
    [analysis, layout],
  )

  useEffect(() => {
    const stop = () => setTouched(true)
    INTERACTIONS.forEach((type) => window.addEventListener(type, stop, { passive: true }))
    return () => INTERACTIONS.forEach((type) => window.removeEventListener(type, stop))
  }, [])

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(frame.current)
    return () => observer.disconnect()
  }, [])

  return (
    <>
      <div
        ref={frame}
        role="img"
        aria-label={`3D model of ${analysis.repo}, with one building per file`}
        className="absolute inset-0"
      >
        <CityScene
          layout={layout}
          layer={layer}
          insets={insets}
          rotating={!touched && visible}
          paused={!visible}
          pageScrolls
        />
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-28 z-20 max-lg:bottom-16">
        <div className="page-width flex max-lg:justify-center">
          <TimeControl />
        </div>
      </div>
    </>
  )
}
