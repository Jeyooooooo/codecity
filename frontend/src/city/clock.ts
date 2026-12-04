import { useSyncExternalStore } from 'react'

const DAY_S = 180 // how long a whole day takes
const STEP = 0.1 // hours, also between two positions of the slider
const SUNRISE = 6.2
const NOON = 12

const prefersStillness = matchMedia('(prefers-reduced-motion: reduce)').matches

/** The time of day in the city. It's kept here, so that it goes on from page to page. */
let hour = prefersStillness ? NOON : SUNRISE
let playing = true
const listeners = new Set<() => void>()

const rounded = () => Math.round(hour / STEP) * STEP
const notify = () => listeners.forEach((listener) => listener())

export const clock = {
  get hour() {
    return hour
  },
  /** Called for each frame in which time passes. */
  advance(seconds: number) {
    if (!playing) return
    const before = rounded()
    hour = (hour + (seconds * 24) / DAY_S) % 24
    if (rounded() !== before) notify()
  },
  setHour(next: number) {
    hour = next % 24
    notify()
  },
  setPlaying(next: boolean) {
    playing = next
    notify()
  },
  /** Listeners hear about every step of a tenth of an hour, and not about every frame. */
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  },
}

export const useHour = () => useSyncExternalStore(clock.subscribe, rounded)
export const usePlaying = () => useSyncExternalStore(clock.subscribe, () => playing)
