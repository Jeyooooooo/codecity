import { Link } from 'react-router'
import { APP_NAME, APP_TAGLINE } from '../config'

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
            <Link key={to} to={to} className="rounded decoration-2 underline-offset-6 hover:underline">
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  )
}
