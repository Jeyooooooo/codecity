import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { wakeServer } from '../api/client'
import { cityPath, parseRepo } from '../api/repoRef'
import { findShowcase, loadShowcaseIndex } from '../api/showcase'
import type { Insets } from '../city/CameraControls'
import { RepoInput } from '../components/RepoInput'
import { ShowcaseGallery } from '../components/ShowcaseGallery'
import { SiteHeader } from '../components/SiteHeader'
import { textLink } from '../components/styles'
import { APP_NAME, APP_TAGLINE, HOME_REPO } from '../config'
import type { Analysis, ShowcaseEntry } from '../types/analysis'
import { useIsDesktop } from '../useMediaQuery'

const LiveCity = lazy(() => import('../components/LiveCity'))

const DESKTOP_INSETS: Insets = { top: 30, right: 0, bottom: 90, left: 520 }
const MOBILE_INSETS: Insets = { top: 50, right: 0, bottom: 320, left: 0 }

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
      <div className="relative h-[92svh] min-h-160 overflow-hidden">
        {analysis && (
          <Suspense>
            <LiveCity
              key={String(isDesktop)}
              analysis={analysis}
              insets={isDesktop ? DESKTOP_INSETS : MOBILE_INSETS}
            />
          </Suspense>
        )}
        <div className="pointer-events-none relative z-20 flex h-full flex-col *:pointer-events-auto">
          <SiteHeader />
          <main className="my-auto w-fit px-10 pb-16 max-lg:mt-auto max-lg:mb-0 max-lg:w-full max-lg:px-5 max-lg:pb-5">
            <h1 className="max-w-140 text-hero leading-[0.98] font-black text-balance max-lg:text-display">
              {APP_TAGLINE}
            </h1>
            <p className="mt-5 mb-8 max-w-104 text-lead leading-snug font-semibold max-lg:mt-3 max-lg:mb-5">
              Height shows lines of code. Color shows what you choose to measure.
            </p>
            <div className="w-128 max-w-full">
              <RepoInput />
            </div>
          </main>
          {analysis && (
            <p className="absolute right-10 bottom-8 max-lg:hidden">
              This island is{' '}
              <Link to={cityPath(parseRepo(HOME_REPO)!)} className={textLink}>
                {analysis.repo}
              </Link>
            </p>
          )}
        </div>
      </div>
      <section
        id="showcase"
        aria-labelledby="showcase-title"
        className="px-10 pt-10 pb-24 max-lg:px-5 max-lg:pb-12"
      >
        <h2 id="showcase-title" className="text-display leading-tight font-black">
          Showcase
        </h2>
        <p className="mb-8 text-lead">These cities are already built, so they open right away.</p>
        {showcase === 'failed' ? (
          <p>The showcase could not be loaded. Reload the page to try again.</p>
        ) : (
          showcase && <ShowcaseGallery entries={showcase} />
        )}
      </section>
    </>
  )
}
