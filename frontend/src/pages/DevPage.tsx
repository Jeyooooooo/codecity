import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { loadShowcase, loadShowcaseIndex } from '../api/showcase'
import { CityScene } from '../city/CityScene'
import { createLayer, type LayerId } from '../city/colorModes'
import { buildCityLayout } from '../city/layout'
import { LayerRail } from '../components/LayerRail'
import type { Analysis, ShowcaseEntry } from '../types/analysis'

/**
 * Temporary page for testing cities, until the real pages arrive in Phase 3.
 * /dev lists the showcase files, /dev?file=small.json opens one, and &stats shows performance.
 */
export function DevPage() {
  const [params] = useSearchParams()
  const file = params.get('file')
  return file ? (
    <ShowcaseCity key={file} file={file} showStats={params.has('stats')} />
  ) : (
    <ShowcaseList />
  )
}

function ShowcaseList() {
  const [entries, setEntries] = useState<ShowcaseEntry[]>([])
  const [error, setError] = useState('')
  useEffect(() => {
    loadShowcaseIndex().then(setEntries, (reason: Error) => setError(reason.message))
  }, [])
  return (
    <main className="p-8">
      <h1 className="text-title font-semibold font-stretch-expanded">Test cities</h1>
      {error && <p role="alert">{error}</p>}
      <ul className="mt-4 space-y-2">
        {entries.map(({ file, repo, files }) => (
          <li key={file}>
            <Link to={`/dev?file=${file}`} className="underline decoration-survey underline-offset-4">
              {repo}
            </Link>{' '}
            <span className="text-survey tabular-nums">{files.toLocaleString('en')} files</span>
          </li>
        ))}
      </ul>
    </main>
  )
}

function ShowcaseCity({ file, showStats }: { file: string; showStats: boolean }) {
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    loadShowcase(file).then(setAnalysis, (reason: Error) => setError(reason.message))
  }, [file])

  if (error) {
    return (
      <main className="p-8">
        <p role="alert">{error}</p>
        <Link to="/dev" className="underline decoration-survey underline-offset-4">
          See the test cities
        </Link>
      </main>
    )
  }
  return analysis && <City analysis={analysis} showStats={showStats} />
}

function City({ analysis, showStats }: { analysis: Analysis; showStats: boolean }) {
  const [layerId, setLayerId] = useState<LayerId>('plain')
  const [selected, setSelected] = useState<number | null>(null)
  const stats = useRef<HTMLParagraphElement>(null)

  const layout = useMemo(() => buildCityLayout(analysis.tree), [analysis])
  const layer = useMemo(
    () =>
      createLayer(
        layerId,
        analysis,
        layout.buildings.map((building) => building.file),
      ),
    [layerId, analysis, layout],
  )

  return (
    <main className="relative h-full overflow-hidden">
      <CityScene
        layout={layout}
        layer={layer}
        name={analysis.repo}
        showLanguage={layerId === 'language'}
        selected={selected}
        onSelect={setSelected}
      >
        {showStats && <StatsProbe output={stats} />}
      </CityScene>
      <div className="absolute top-4 left-4 z-20 max-md:top-2 max-md:right-2 max-md:left-2">
        <LayerRail active={layerId} legend={layer.legend} onChange={setLayerId} />
      </div>
      {showStats && (
        <p
          ref={stats}
          className="absolute right-4 bottom-4 rounded border border-survey bg-plan-deep px-3 py-1.5 text-note tabular-nums"
        />
      )}
    </main>
  )
}

/** Draws continuously and reports the frame rate, so only use it for measuring. */
function StatsProbe({ output }: { output: React.RefObject<HTMLParagraphElement | null> }) {
  const { gl, invalidate } = useThree()
  const counter = useRef({ frames: 0, since: performance.now() })
  useFrame(() => {
    const now = performance.now()
    const elapsed = now - counter.current.since
    counter.current.frames++
    if (elapsed >= 500 && output.current) {
      const fps = Math.round((counter.current.frames * 1000) / elapsed)
      const { calls, triangles } = gl.info.render
      output.current.textContent = `${fps} frames per second, ${calls} draw calls, ${triangles.toLocaleString('en')} triangles`
      counter.current = { frames: 0, since: now }
    }
    invalidate()
  })
  return null
}
