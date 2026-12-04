import { Link, useLocation, useResolvedPath, type LinkProps } from 'react-router'
import { canAnimatePages, glideOnce } from '../motion'

/** A link within the app. It glides to a place on the same page, and animates the way to another. */
export function PageLink({ to, onClick, ...props }: LinkProps) {
  const { pathname } = useLocation()
  const target = useResolvedPath(to)
  const isSamePage = target.pathname === pathname
  return (
    <Link
      to={to}
      aria-current={isSamePage && !target.hash ? 'page' : undefined}
      viewTransition={!isSamePage && canAnimatePages()}
      onClick={(event) => {
        onClick?.(event)
        if (isSamePage) glideOnce()
      }}
      {...props}
    />
  )
}
