import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from '../api/client'
import { cityPath, INVALID_REPO_MESSAGE, parseRepo, type RepoRef } from '../api/repoRef'
import { useCity } from '../api/useCity'
import type { Insets } from '../city/CameraControls'
import { CityScene } from '../city/CityScene'
import { createLayer, type LayerId } from '../city/colorModes'
import { buildCityLayout, type Building } from '../city/layout'
import { ErrorMessage } from '../components/ErrorMessage'
import { Inspector } from '../components/Inspector'
import { LayerRail } from '../components/LayerRail'
import { LoadingState } from '../components/LoadingState'
import { ScaleBar, ScaleText } from '../components/ScaleBar'
import { SearchBox } from '../components/SearchBox'
import { HomeLink, SiteHeader } from '../components/SiteHeader'
import { SiteReport } from '../components/SiteReport'
import { TitleBlock, TitleLine } from '../components/TitleBlock'
import { APP_NAME } from '../config'
import { isFocusFree } from '../focus'
import type { Analysis } from '../types/analysis'
import { useIsDesktop } from '../useMediaQuery'

const OverviewPanel = lazy(() => import('../components/OverviewPanel')) // has the chart library

/** /city/:owner/:name */
export default function CityPage() {
  const { owner = '', name = '' } = useParams()
  const address = `${owner}/${name}`
  const repo = parseRepo(address)
  return (
    <>
      <title>{`${address} - ${APP_NAME}`}</title>
      {repo ? (
        <LoadedCity key={address} repo={repo} />
      ) : (
        <Notice>
          <ErrorMessage
            error={new ApiError('invalid', INVALID_REPO_MESSAGE)}
            repo={address}
            onRetry={() => undefined}
          />
        </Notice>
      )}
    </>
  )
}

function LoadedCity({ repo }: { repo: RepoRef }) {
  const [state, retry] = useCity(repo)
  const address = `${repo.owner}/${repo.name}`
  switch (state.status) {
    case 'loading':
      return (
        <Notice>
          <LoadingState repo={address} step={state.step} wokeServer={state.wokeServer} />
        </Notice>
      )
    case 'error':
      return (
        <Notice>
          <ErrorMessage error={state.error} repo={address} onRetry={retry} />
        </Notice>
      )
    case 'ready':
      return <City analysis={state.analysis} />
  }
}

/** A message where the city would be. */
function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-col blueprint p-4 max-lg:p-2">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center py-8">
        {children}
      </main>
    </div>
  )
}

type PanelId = 'report' | 'overview'

const DESKTOP_INSETS: Insets = { top: 72, right: 40, bottom: 150, left: 272 }
const DOCK_INSET = 352 // the right side while it holds panels
const MOBILE_INSETS: Insets = { top: 190, right: 0, bottom: 100, left: 0 }
const PIN_SPACE = 90 // the camera aims at the ground, so leave room for the building and its pin
const SHEET_SHARE = 0.45 // of the window's height, the same as in the class name below

function City({ analysis }: { analysis: Analysis }) {
  const navigate = useNavigate()
  const isDesktop = useIsDesktop()
  const [layerId, setLayerId] = useState<LayerId>('plain')
  const [selected, setSelected] = useState<number | null>(null)
  const [glideTo, setGlideTo] = useState<{ building: Building } | null>(null)
  const [panel, setPanel] = useState<PanelId | null>(null)

  const layout = useMemo(() => buildCityLayout(analysis.tree), [analysis])
  const files = useMemo(() => layout.buildings.map((building) => building.file), [layout])
  const paths = useMemo(() => files.map((file) => file.path), [files])
  const layer = useMemo(() => createLayer(layerId, analysis, files), [layerId, analysis, files])

  const page = useRef<HTMLElement>(null!)
  const opener = useRef<Element | null>(null) // the control that selected the building
  const toggles = useRef<HTMLDivElement>(null!)

  const selectFromScene = useCallback((index: number | null) => {
    if (index !== null) opener.current = null
    setSelected(index)
  }, [])

  const visit = (index: number) => {
    opener.current = document.activeElement
    if (!isDesktop && opener.current instanceof HTMLInputElement) {
      opener.current.blur() // hides the on-screen keyboard, which would cover the details
      opener.current = null
    }
    setSelected(index)
    setGlideTo({ building: layout.buildings[index] })
  }

  // Closing the inspector removes its focused button. Continue from where the user came.
  useEffect(() => {
    if (selected !== null || !isFocusFree()) return
    const target = opener.current?.isConnected ? (opener.current as HTMLElement) : page.current
    target.focus({ preventScroll: true })
  }, [selected])

  const togglePanel = (id: PanelId) => {
    setPanel(panel === id ? null : id)
    if (!isDesktop) setSelected(null) // the bottom sheet shows one thing at a time
  }
  const closePanel = () => {
    toggles.current.querySelector<HTMLElement>(`[aria-controls="${panel}"]`)?.focus()
    setPanel(null)
  }

  const file = selected === null ? null : files[selected]
  const panelOpen = panel !== null || file !== null
  const insets = useInsets(isDesktop, panelOpen, file !== null)

  const inspector = file && (
    <Inspector file={file} summary={analysis.summary} onClose={() => setSelected(null)} />
  )
  const openPanel = panel && (
    <div
      className="flex min-h-0 flex-1 flex-col justify-start"
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key === 'Escape' && selected === null) closePanel()
      }}
    >
      {panel === 'report' ? (
        <SiteReport
          id="report"
          hotspots={analysis.hotspots}
          selectedPath={file?.path ?? null}
          onPick={(path) => visit(paths.indexOf(path))}
          onClose={closePanel}
        />
      ) : (
        <Suspense fallback={<PanelPlaceholder />}>
          <OverviewPanel id="overview" analysis={analysis} onClose={closePanel} />
        </Suspense>
      )}
    </div>
  )
  const search = (
    <SearchBox
      paths={paths}
      onPickFile={visit}
      onOpenRepo={(repo) => void navigate(cityPath(repo))}
    />
  )
  const rail = <LayerRail active={layerId} legend={layer.legend} onChange={setLayerId} />
  const panelToggles = (
    <div
      ref={toggles}
      className="pointer-events-auto flex shrink-0 divide-x divide-survey/60 rounded border border-survey bg-plan-deep"
    >
      <PanelToggle id="report" open={panel === 'report'} onToggle={togglePanel}>
        Site report
      </PanelToggle>
      <PanelToggle id="overview" open={panel === 'overview'} onToggle={togglePanel}>
        Overview
      </PanelToggle>
      {isDesktop && (
        <Link
          to="/about"
          className="flex items-center px-4 text-survey hover:text-model focus-visible:-outline-offset-2"
        >
          About
        </Link>
      )}
    </div>
  )

  return (
    <main ref={page} tabIndex={-1} className="relative h-dvh overflow-clip outline-none">
      <h1 className="sr-only">{analysis.repo} as a city</h1>
      <div className="absolute inset-0">
        <CityScene
          layout={layout}
          layer={layer}
          name={analysis.repo}
          showLanguage={layerId === 'language'}
          selected={selected}
          onSelect={selectFromScene}
          insets={insets}
          glideTo={glideTo}
        />
      </div>
      <p role="status" className="sr-only">
        {file && `Selected ${file.path}`}
      </p>

      {isDesktop ? (
        <div className="pointer-events-none absolute inset-4 z-20 flex flex-col gap-4">
          <header className="flex justify-between">
            <div className="pointer-events-auto flex divide-x divide-survey/60 rounded border border-survey bg-plan-deep">
              <HomeLink />
              {search}
            </div>
            {panelToggles}
          </header>
          <div className="flex min-h-0 flex-1 justify-between gap-4">
            <div className="flex min-h-0 w-60 shrink-0 flex-col justify-between gap-4">
              <div className="pointer-events-auto flex min-h-0 flex-col">{rail}</div>
              <div className="pointer-events-auto shrink-0">
                <ScaleBar scale={layout.heightScale} />
              </div>
            </div>
            <div className="flex min-h-0 min-w-0 gap-4">
              <div className="pointer-events-auto min-w-0 self-end">
                <TitleBlock analysis={analysis} />
              </div>
              {panelOpen && (
                <div className="pointer-events-none flex min-h-0 w-80 shrink-0 flex-col gap-4 *:pointer-events-auto">
                  {inspector}
                  {openPanel}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="pointer-events-none absolute inset-2 z-20 flex flex-col justify-between gap-2">
          <div className="pointer-events-auto flex flex-col gap-2">
            <header className="flex divide-x divide-survey/60 rounded border border-survey bg-plan-deep">
              <HomeLink />
              {search}
            </header>
            {rail}
          </div>
          <div className="flex flex-col gap-2">
            <div className="flex items-stretch justify-between gap-2">
              <div className="pointer-events-auto flex items-center rounded border border-survey bg-plan-deep px-3 text-note tabular-nums">
                <ScaleText scale={layout.heightScale} />
              </div>
              {panelToggles}
            </div>
            {panelOpen ? (
              <div className="pointer-events-auto flex max-h-[45svh] flex-col">
                {inspector ?? openPanel}
              </div>
            ) : (
              <div className="pointer-events-auto">
                <TitleLine analysis={analysis} />
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  )
}

/** Keeps the city centered in the part of the window that panels leave free. */
function useInsets(isDesktop: boolean, panelOpen: boolean, hasSelection: boolean): Insets {
  return useMemo(() => {
    if (isDesktop) return panelOpen ? { ...DESKTOP_INSETS, right: DOCK_INSET } : DESKTOP_INSETS
    if (!panelOpen) return MOBILE_INSETS
    return {
      ...MOBILE_INSETS,
      top: MOBILE_INSETS.top + (hasSelection ? PIN_SPACE : 0),
      bottom: window.innerHeight * SHEET_SHARE + 56,
    }
  }, [isDesktop, panelOpen, hasSelection])
}

interface PanelToggleProps {
  id: PanelId
  open: boolean
  onToggle: (id: PanelId) => void
  children: ReactNode
}

function PanelToggle({ id, open, onToggle, children }: PanelToggleProps) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={id}
      onClick={() => onToggle(id)}
      className="cursor-pointer border-b-2 border-b-transparent px-4 pt-2 pb-1.5 text-survey hover:text-model focus-visible:-outline-offset-2 aria-expanded:border-b-flag aria-expanded:text-model max-lg:px-3"
    >
      {children}
    </button>
  )
}

const PanelPlaceholder = () => (
  <p className="rounded border border-survey bg-plan-deep px-4 py-3 text-survey">Loading charts</p>
)
