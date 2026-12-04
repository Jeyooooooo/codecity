import { PageLink } from '../components/PageLink'
import { SiteHeader } from '../components/SiteHeader'
import { textLink } from '../components/styles'
import { APP_NAME } from '../config'

export function NotFound() {
  return (
    <>
      <title>{`Page not found - ${APP_NAME}`}</title>
      <SiteHeader />
      <main className="page-width pt-16">
        <h1 className="text-display leading-[1.05] font-black">This road goes nowhere</h1>
        <p className="mt-5 max-w-xl text-lead">
          There&apos;s no page at this address. City addresses look like{' '}
          <span className="font-mono wrap-anywhere">/city/owner/repo</span>.
        </p>
        <p className="mt-7">
          <PageLink to="/" className={textLink}>
            Go to the home page
          </PageLink>
        </p>
      </main>
    </>
  )
}
