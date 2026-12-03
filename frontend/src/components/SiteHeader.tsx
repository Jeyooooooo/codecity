import { Link, NavLink } from 'react-router'
import { APP_NAME } from '../config'

export function HomeLink({ className = 'rounded pt-1 text-title leading-none' }) {
  return (
    <Link to="/" className={`shrink-0 font-black ${className}`}>
      {APP_NAME}
    </Link>
  )
}

/** The top of every page except the city, which has search and panels instead. */
export function SiteHeader() {
  return (
    <header className="flex items-center justify-between gap-6 px-10 py-7 max-lg:px-5 max-lg:py-4">
      <HomeLink />
      <nav aria-label="Main" className="flex gap-7 font-semibold max-lg:gap-5">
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
  'rounded decoration-2 underline-offset-6 hover:underline aria-[current=page]:underline aria-[current=page]:decoration-pin'
