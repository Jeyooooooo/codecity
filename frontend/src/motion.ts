import { useEffect, useRef, useState } from 'react'

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Whether going to another page can be animated. See "tide" in index.css. */
export const canAnimatePages = () => 'startViewTransition' in document && !prefersReducedMotion()

const LONGEST_GLIDE_MS = 1500
let glideTimer = 0

/**
 * Scroll smoothly the next time the page scrolls by itself. It isn't always on, because a page that
 * has just opened must start at its place instead of traveling there.
 */
export function glideOnce() {
  const { dataset } = document.documentElement
  const stop = () => delete dataset.gliding
  dataset.gliding = ''
  clearTimeout(glideTimer)
  glideTimer = window.setTimeout(stop, LONGEST_GLIDE_MS) // if there was nowhere to go
  window.addEventListener('scrollend', stop, { once: true })
}

const observer = new IntersectionObserver(
  (entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue
      ;(target as HTMLElement).dataset.seen = 'true'
      observer.unobserve(target)
    }
  },
  { rootMargin: '0px 0px -15%' },
)

/**
 * Spread this on an element to animate what's inside it once it scrolls into view. The classes
 * `rise-in`, `drop-in`, and `wipe-in` say how.
 */
export const whenSeen = {
  'data-seen': 'false',
  ref: (element: Element | null) => {
    if (!element) return
    observer.observe(element)
    return () => observer.unobserve(element)
  },
} as const

/** The section being read, for marking it in a list of sections. */
export function useCurrentSection(ids: string[]): [id: string, choose: (id: string) => void] {
  const linked = ids.find((id) => id === window.location.hash.slice(1))
  const [current, setCurrent] = useState(linked ?? ids[0])
  // A chosen section near the end of the page can't reach the top, so it stays the current one until
  // the reader scrolls on.
  const chosen = useRef(linked !== undefined)

  useEffect(() => {
    const update = () => {
      if (chosen.current) return
      const { scrollHeight, clientHeight, scrollTop } = document.documentElement
      // The line moves from the top of the window to the bottom, so every section gets its turn.
      const progress = scrollTop / Math.max(1, scrollHeight - clientHeight)
      const line = clientHeight * Math.min(1, 0.15 + 0.85 * progress)
      const passed = ids.filter((id) => {
        const section = document.getElementById(id)
        return section !== null && section.getBoundingClientRect().top <= line
      })
      setCurrent(passed.at(-1) ?? ids[0])
    }
    const release = () => {
      chosen.current = false
    }
    const inputs = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const
    update()
    window.addEventListener('scroll', update, { passive: true })
    inputs.forEach((type) => window.addEventListener(type, release, { passive: true }))
    return () => {
      window.removeEventListener('scroll', update)
      inputs.forEach((type) => window.removeEventListener(type, release))
    }
  }, [ids])

  const choose = (id: string) => {
    chosen.current = true
    setCurrent(id)
  }
  return [current, choose]
}
