import { Link } from 'react-router'
import { SiteHeader } from '../components/SiteHeader'
import { APP_NAME } from '../config'

export function NotFound() {
  return (
    <div className="min-h-full blueprint p-4 max-lg:p-2">
      <title>{`Page not found - ${APP_NAME}`}</title>
      <SiteHeader />
      <main className="mx-auto mt-24 w-full max-w-xl rounded border border-survey bg-plan-deep p-6">
        <h1 className="text-title font-semibold font-stretch-expanded">Page not found</h1>
        <p className="mt-3">
          There&apos;s nothing at this address. City addresses look like{' '}
          <span className="font-mono wrap-anywhere">/city/owner/repo</span>.
        </p>
        <p className="mt-5">
          <Link to="/" className="underline decoration-survey underline-offset-4">
            Go to the home page
          </Link>
        </p>
      </main>
    </div>
  )
}
