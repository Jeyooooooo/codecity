import { useEffect } from 'react'
import { useLocation, useNavigationType } from 'react-router'

/** Start new pages at the top. The browser restores the position for Back and Forward. */
export function ScrollToTop() {
  const { pathname, hash } = useLocation()
  const navigation = useNavigationType()
  useEffect(() => {
    if (navigation !== 'POP' && !hash) window.scrollTo(0, 0)
  }, [pathname, hash, navigation])
  return null
}
