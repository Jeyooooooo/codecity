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
import { useNavigate, useParams } from 'react-router'
import { ApiError } from '../api/client'
import { cityPath, INVALID_REPO_MESSAGE, parseRepo, type RepoRef } from '../api/repoRef'
import { useCity } from '../api/useCity'
import type { Insets } from '../city/CameraControls'
import { CityScene } from '../city/CityScene'
import { createLayer, type LayerId } from '../city/colorModes'
import { buildCityLayout, type Building } from '../city/layout'
import { ErrorMessage } from '../components/ErrorMessage'
import { HeightText } from '../components/HeightKey'
import { HotspotPanel } from '../components/HotspotPanel'
import { Inspector } from '../components/Inspector'
import { LoadingState } from '../components/LoadingState'
import { MapKey } from '../components/MapKey'
import { PageLink } from '../components/PageLink'
import { SearchBox } from '../components/SearchBox'
import { HomePill, SiteHeader } from '../components/SiteHeader'
import { pill } from '../components/styles'
import { TimeControl } from '../components/TimeControl'
import { WelcomeLine, WelcomeSign } from '../components/WelcomeSign'
import { APP_NAME } from '../config'
import { isFocusFree } from '../focus'
import { canAnimatePages } from '../motion'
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
    <div className="flex min-h-full flex-col">
      <SiteHeader />
      <main className="page-width flex flex-1 flex-col justify-center pt-4 pb-24 max-lg:pb-10">
        {children}
      </main>
    </div>
  )
}

type PanelId = 'hotspots' | 'overview'

const DESKTOP_INSETS: Insets = { top: 40, right: 20, bottom: 90, left: 380 }
const DOCK_INSET = 376 // the right side while it holds panels
const MOBILE_INSETS: Insets = { top: 170, right: 0, bottom: 160, left: 0 }
const PIN_SPACE = 150 // the camera aims at the ground, so leave room for the building and its pin
const SHEET_SHARE = 0.45 // of the window's height, the same as in the class name below

function City({ analysis }: { analysis: Analysis }) {
  const navigate = useNavigate()
  const isDesktop = useIsDesktop()
  const [layerId, setLayerId] = useState<LayerId>('purpose')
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

  const inspector = selected !== null && (
    <Inspector
      building={layout.buildings[selected]}
      summary={analysis.summary}
      onClose={() => setSelected(null)}
    />
  )
  const openPanel = panel && (
    <div
      className="flex min-h-0 flex-1 flex-col justify-start"
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key === 'Escape' && selected === null) closePanel()
      }}
    >
      {panel === 'hotspots' ? (
        <HotspotPanel
          id="hotspots"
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
      onOpenRepo={(repo) =>
        void navigate(cityPath(repo), { viewTransition: canAnimatePages() })
      }
    />
  )
  const mapKey = (
    <MapKey
      active={layerId}
      legend={layer.legend}
      onChange={setLayerId}
      scale={layout.heightScale}
    />
  )
  // The layers that measure something are always shown in the light of noon.
  const timeControl = layer.colorOf ? (
    <p className="w-fit rounded-full bg-paper px-4 pt-2.5 pb-2 leading-tight">
      Always daylight in this layer
    </p>
  ) : (
    <TimeControl />
  )
  const panelToggles = (
    <div ref={toggles} className="pointer-events-auto flex shrink-0 justify-end gap-2">
      <PanelToggle id="hotspots" open={panel === 'hotspots'} onToggle={togglePanel}>
        Hotspots
      </PanelToggle>
      <PanelToggle id="overview" open={panel === 'overview'} onToggle={togglePanel}>
        Overview
      </PanelToggle>
      {isDesktop && (
        <PageLink to="/about" className={pill}>
          About
        </PageLink>
      )}
    </div>
  )

  return (
    <main ref={page} tabIndex={-1} className="relative h-dvh overflow-clip outline-none">
      <div className="absolute inset-0">
        <CityScene
          layout={layout}
          layer={layer}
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
        <div className="pointer-events-none absolute inset-6 z-20 flex justify-between gap-6">
          <div className="flex min-h-0 w-84 shrink-0 flex-col gap-5">
            <header className="pointer-events-auto relative z-10 flex items-center gap-2">
              <HomePill />
              {search}
            </header>
            <div className="pointer-events-auto shrink-0">
              <WelcomeSign analysis={analysis} />
            </div>
            <div className="pointer-events-auto mt-auto flex min-h-0 flex-col">{mapKey}</div>
          </div>
          <div className="flex min-h-0 w-88 shrink-0 flex-col gap-4">
            {panelToggles}
            {panelOpen ? (
              <div className="pointer-events-none flex min-h-0 flex-1 flex-col gap-4 *:pointer-events-auto">
                {inspector}
                {openPanel}
              </div>
            ) : (
              <div className="mt-auto flex justify-end">{timeControl}</div>
            )}
          </div>
        </div>
      ) : (
        <div className="pointer-events-none absolute inset-3 z-20 flex flex-col justify-between gap-2">
          <div className="pointer-events-auto flex min-w-0 flex-col gap-2">
            <header className="flex items-center gap-2">
              <HomePill />
              {search}
            </header>
            {mapKey}
          </div>
          <div className="flex flex-col gap-2">
            {!panelOpen && timeControl}
            <div className="flex items-center justify-between gap-2">
              <div className="pointer-events-auto rounded-full bg-paper px-3.5 pt-2 pb-1.5 text-note tabular-nums">
                <HeightText scale={layout.heightScale} />
              </div>
              {panelToggles}
            </div>
            {panelOpen ? (
              <div className="pointer-events-auto flex max-h-[45svh] flex-col">
                {inspector || openPanel}
              </div>
            ) : (
              <div className="pointer-events-auto">
                <WelcomeLine analysis={analysis} />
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
      className={`${pill} aria-expanded:bg-ink aria-expanded:text-paper`}
    >
      {children}
    </button>
  )
}

const PanelPlaceholder = () => (
  <p className="rounded-panel bg-paper px-6 pt-5 pb-4">Loading charts</p>
)
