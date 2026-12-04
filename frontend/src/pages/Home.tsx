import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { wakeServer } from '../api/client'
import { cityPath, parseRepo } from '../api/repoRef'
import { findShowcase, getLoadedIndex, loadShowcaseIndex } from '../api/showcase'
import type { Insets } from '../city/CameraControls'
import { PageLink } from '../components/PageLink'
import { ReadingGuide } from '../components/ReadingGuide'
import { RepoInput } from '../components/RepoInput'
import { Dunes, Shore } from '../components/Shore'
import { ShowcaseGallery } from '../components/ShowcaseGallery'
import { SiteFooter } from '../components/SiteFooter'
import { SiteHeader } from '../components/SiteHeader'
import { textLink } from '../components/styles'
import { APP_NAME, APP_TAGLINE, HOME_REPO } from '../config'
import type { Analysis, ShowcaseEntry } from '../types/analysis'
import { useIsDesktop } from '../useMediaQuery'

const LiveCity = lazy(() => import('../components/LiveCity'))

// The space that the text above and the beach below take
const DESKTOP_INSETS: Insets = { top: 330, right: 0, bottom: 80, left: 0 }
const MOBILE_INSETS: Insets = { top: 345, right: 0, bottom: 60, left: 0 }

export default function Home() {
  const isDesktop = useIsDesktop()
  const { hash } = useLocation()
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [showcase, setShowcase] = useState<ShowcaseEntry[] | 'failed' | null>(
    getLoadedIndex,
  )

  useEffect(() => {
    wakeServer().catch(() => undefined) // only a head start for the server, so stay quiet
    loadShowcaseIndex().then(setShowcase, () => setShowcase('failed'))
    void findShowcase(parseRepo(HOME_REPO)!).then(setAnalysis)
    void import('./CityPage') // most links here lead there, so have it ready
  }, [])

  // The page was too short to scroll to the section before the gallery had loaded, so do it now.
  const wasTooShort = useRef(showcase === null)
  useEffect(() => {
    if (!wasTooShort.current || showcase === null) return
    wasTooShort.current = false
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView()
  }, [hash, showcase])

  return (
    <>
      <title>{`${APP_NAME} - ${APP_TAGLINE}`}</title>
      <div className="relative h-[max(100svh,52rem)] overflow-hidden max-lg:h-[max(100svh,44rem)]">
        {analysis && (
          <Suspense>
            <LiveCity
              key={String(isDesktop)}
              analysis={analysis}
              insets={isDesktop ? DESKTOP_INSETS : MOBILE_INSETS}
            />
          </Suspense>
        )}
        <div className="on-sea pointer-events-none relative z-20 *:pointer-events-auto">
          <SiteHeader />
          <main className="mx-auto max-w-5xl px-5 pt-3 text-center max-lg:pt-2">
            <h1 className="text-hero leading-none font-black text-balance max-xl:text-display">
              {APP_TAGLINE}
            </h1>
            <p className="mx-auto mt-4 mb-6 max-w-160 text-lead leading-snug font-bold text-balance max-lg:mt-3 max-lg:mb-5">
              Height shows lines of code. Color shows what you choose to measure.
            </p>
            <div className="mx-auto w-136 max-w-full text-left">
              <RepoInput />
            </div>
          </main>
        </div>
        {analysis && (
          <div className="pointer-events-none absolute inset-x-0 bottom-28 z-20 max-lg:hidden">
            <div className="page-width flex h-11 items-center justify-end">
              <p className="pointer-events-auto rounded-full bg-paper px-4 pt-2 pb-1.5">
                You&apos;re looking at {parseRepo(HOME_REPO)!.name}, a real project.{' '}
                <PageLink to={cityPath(parseRepo(HOME_REPO)!)} className={textLink}>
                  Explore it
                </PageLink>
              </p>
            </div>
          </div>
        )}
      </div>
      <section id="showcase" aria-labelledby="showcase-title" className="on-beach relative z-20">
        <Shore />
        <div className="page-width pt-8 pb-40 max-lg:pt-6 max-lg:pb-24">
          <h2
            id="showcase-title"
            className="text-display leading-tight font-black max-lg:text-title"
          >
            Showcase
          </h2>
          <p className="mt-1 mb-8 text-lead">
            These cities are already built, so they open right away.
          </p>
          {showcase === 'failed' ? (
            <p>The showcase could not be loaded. Reload the page to try again.</p>
          ) : (
            showcase && <ShowcaseGallery entries={showcase} />
          )}
        </div>
      </section>
      <section className="on-meadow relative z-20">
        <Dunes />
        <div className="page-width pt-4 pb-20 max-lg:pb-12">
          <ReadingGuide />
        </div>
      </section>
      <div className="relative z-20">
        <SiteFooter />
      </div>
    </>
  )
}
