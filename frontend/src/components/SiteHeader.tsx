import { Link, NavLink } from 'react-router'
import { APP_NAME } from '../config'
import { pill } from './styles'

/** The logo is a C-shaped island with a tower whose windows are lines of code. */
export function HomeLink() {
  return (
    <Link
      to="/"
      className="flex shrink-0 items-center gap-2.5 rounded text-title leading-none font-black max-sm:gap-2"
    >
      <img src="/logo.svg" alt="" className="size-11 max-lg:size-9 max-sm:-mx-0.5 max-sm:size-8" />
      <span className="pt-1">{APP_NAME}</span>
    </Link>
  )
}

/** The same link as a pill, for the controls that float over the city. */
export function HomePill() {
  return (
    <Link to="/" className={`shrink-0 font-black ${pill}`}>
      <img src="/logo.svg" alt="" className="-my-1.5 -ml-1 size-7" />
      {APP_NAME}
    </Link>
  )
}

/** The top of every page except the city, which has search and panels instead. */
export function SiteHeader() {
  return (
    <header className="page-width flex items-center justify-between gap-6 py-7 max-lg:py-4">
      <HomeLink />
      <nav aria-label="Main" className="flex gap-7 font-semibold max-lg:gap-5 max-sm:gap-4">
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
