import { Link, NavLink } from 'react-router'
import { APP_NAME } from '../config'

export function HomeLink() {
  return (
    <Link
      to="/"
      className="flex shrink-0 items-center px-4 py-2 text-lead font-bold font-stretch-expanded focus-visible:-outline-offset-2 max-lg:px-3 max-lg:text-body"
    >
      {APP_NAME}
    </Link>
  )
}

/** The bar at the top of every page except the city, which has search and panels instead. */
export function SiteHeader() {
  return (
    <header className="flex w-fit divide-x divide-survey/60 rounded border border-survey bg-plan-deep">
      <HomeLink />
      <nav aria-label="Main" className="flex divide-x divide-survey/60">
        <Link to="/#showcase" className={LINK}>
          Showcase
        </Link>
        <NavLink to="/about" className={LINK}>
          About
        </NavLink>
      </nav>
    </header>
  )
}

const LINK =
  'flex items-center px-4 py-2 text-survey hover:text-model focus-visible:-outline-offset-2 aria-[current=page]:text-model max-lg:px-3'
