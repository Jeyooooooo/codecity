import { useEffect, useRef } from 'react'
import { clock, useHour, usePlaying } from '../city/clock'
import { DAY_RAMP, partOfDay } from '../city/daylight'
import { useReducedMotion } from '../useMediaQuery'

/** Shows the time of day in the city, and lets the visitor pause it or choose another time. */
export function TimeControl() {
  const hour = useHour()
  const playing = usePlaying()
  const reducedMotion = useReducedMotion()
  const name = partOfDay(hour)
  const slider = useRef<HTMLInputElement>(null!)

  // A sideways swipe on a touchpad that goes on past the end of the slider would reach the browser,
  // which takes it as "go back a page". React only adds passive listeners, which can't stop that.
  useEffect(() => {
    const element = slider.current
    const keepSwipe = (event: WheelEvent) => {
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) event.preventDefault()
    }
    element.addEventListener('wheel', keepSwipe, { passive: false })
    return () => element.removeEventListener('wheel', keepSwipe)
  }, [])

  // The pointer may be released anywhere, not only on the slider.
  useEffect(() => {
    const release = () => clock.hold(false)
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    return () => {
      release()
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
    }
  }, [])
  const time = `${Math.floor(hour)}:${String(Math.floor((hour % 1) * 60)).padStart(2, '0')}`

  return (
    <div
      role="group"
      aria-label="Time of day"
      className="pointer-events-auto flex w-fit items-center gap-3 rounded-full bg-paper py-1.5 pr-5 pl-2 text-ink"
    >
      {/* With reduced motion, no time passes by itself. */}
      {reducedMotion ? (
        <span className="w-1" />
      ) : (
        <button
          type="button"
          aria-label={playing ? 'Pause the time' : 'Let time pass'}
          onClick={() => clock.setPlaying(!playing)}
          className="pressable flex size-8 cursor-pointer items-center justify-center rounded-full bg-mist hover:bg-ink hover:text-paper"
        >
          <svg viewBox="0 0 16 16" className="size-4 fill-current" aria-hidden>
            <path d={playing ? 'M4 2.5h3v11H4zM9 2.5h3v11H9z' : 'M4.5 2.2 13.5 8l-9 5.8z'} />
          </svg>
        </button>
      )}
      <span className="w-20 pt-0.5 leading-tight font-semibold">{name}</span>
      <input
        ref={slider}
        type="range"
        min={0}
        max={23.9}
        step={0.1}
        value={hour}
        onChange={(event) => clock.setHour(Number(event.target.value))}
        onPointerDown={() => clock.hold(true)}
        aria-label="Time of day"
        aria-valuetext={`${name}, ${time}`}
        className="day-slider w-36"
        style={{ backgroundImage: DAY_RAMP }}
      />
    </div>
  )
}
