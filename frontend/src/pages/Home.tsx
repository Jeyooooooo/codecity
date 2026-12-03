import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { wakeServer } from '../api/client'
import { cityPath, parseRepo } from '../api/repoRef'
import { findShowcase, loadShowcaseIndex } from '../api/showcase'
import type { Insets } from '../city/CameraControls'
import { RepoInput } from '../components/RepoInput'
import { ShowcaseGallery } from '../components/ShowcaseGallery'
import { SiteHeader } from '../components/SiteHeader'
import { APP_NAME, APP_TAGLINE, HOME_REPO } from '../config'
import type { Analysis, ShowcaseEntry } from '../types/analysis'
import { useIsDesktop } from '../useMediaQuery'

const LiveCity = lazy(() => import('../components/LiveCity'))

const DESKTOP_INSETS: Insets = { top: 40, right: 24, bottom: 40, left: 560 }
const MOBILE_INSETS: Insets = { top: 56, right: 0, bottom: 300, left: 0 }

export default function Home() {
  const isDesktop = useIsDesktop()
  const { hash } = useLocation()
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [showcase, setShowcase] = useState<ShowcaseEntry[] | 'failed' | null>(null)

  useEffect(() => {
    wakeServer().catch(() => undefined) // only a head start for the server, so stay quiet
    loadShowcaseIndex().then(setShowcase, () => setShowcase('failed'))
    void findShowcase(parseRepo(HOME_REPO)!).then(setAnalysis)
  }, [])

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
  }, [hash, showcase]) // again after the gallery has loaded, because the page is taller then

  return (
    <>
      <title>{`${APP_NAME} - ${APP_TAGLINE}`}</title>
      <main>
        <section className="relative h-[88svh] min-h-152 overflow-hidden border-b border-survey/60 max-lg:min-h-144">
          {analysis && (
            <Suspense>
              <LiveCity
                key={String(isDesktop)}
                analysis={analysis}
                insets={isDesktop ? DESKTOP_INSETS : MOBILE_INSETS}
              />
            </Suspense>
          )}
          <div className="pointer-events-none absolute inset-4 z-20 flex flex-col justify-between max-lg:inset-2">
            <div className="pointer-events-auto w-fit">
              <SiteHeader />
            </div>
            <div className="pointer-events-auto rounded border border-survey bg-plan-deep p-8 max-lg:p-4 lg:my-auto lg:w-130">
              <h1 className="text-hero leading-[1.05] font-bold text-balance font-stretch-expanded max-lg:text-title">
                {APP_TAGLINE}
              </h1>
              <p className="mt-4 mb-6 text-lead max-lg:mt-2 max-lg:mb-4 max-lg:text-body">
                Height shows lines of code. Color shows what you choose to measure.
              </p>
              <RepoInput />
            </div>
          </div>
          {analysis && (
            <p className="absolute right-4 bottom-4 z-20 rounded border border-survey bg-plan-deep px-3 py-1.5 text-note max-lg:hidden">
              This model is{' '}
              <Link
                to={cityPath(parseRepo(HOME_REPO)!)}
                className="font-semibold underline decoration-survey underline-offset-4"
              >
                {analysis.repo}
              </Link>
            </p>
          )}
        </section>
        <section
          id="showcase"
          aria-labelledby="showcase-title"
          className="mx-auto max-w-6xl px-8 py-12 max-lg:px-4 max-lg:py-8"
        >
          <h2 id="showcase-title" className="text-title font-semibold font-stretch-expanded">
            Showcase
          </h2>
          <p className="mt-1 mb-6 text-survey">These cities are already built, so they open right away.</p>
          {showcase === 'failed' ? (
            <p>The showcase could not be loaded. Reload the page to try again.</p>
          ) : (
            showcase && <ShowcaseGallery entries={showcase} />
          )}
        </section>
      </main>
    </>
  )
}
