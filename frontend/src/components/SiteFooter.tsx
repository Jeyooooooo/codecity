import { APP_NAME, APP_TAGLINE } from '../config'
import { PageLink } from './PageLink'

export function SiteFooter() {
  return (
    <footer className="bg-sign text-paper">
      <div className="page-width flex flex-wrap items-center justify-between gap-x-10 gap-y-4 py-8">
        <p className="leading-snug">
          <strong className="block text-lead font-black">{APP_NAME}</strong>
          {APP_TAGLINE}
        </p>
        <nav aria-label="Footer" className="flex gap-7 font-semibold">
          {[
            ['/', 'Home'],
            ['/#showcase', 'Showcase'],
            ['/about', 'About'],
          ].map(([to, label]) => (
            <PageLink key={to} to={to} className="nav-link after:bg-current!">
              {label}
            </PageLink>
          ))}
        </nav>
      </div>
    </footer>
  )
}
