import { useEffect, useId, useRef, type ReactNode } from 'react'
import { isFocusFree } from '../focus'

interface PanelProps {
  id?: string
  title: ReactNode
  closeLabel: string
  onClose: () => void
  className?: string
  /** Move focus here when the panel opens, unless the user is still at another control. */
  takesFocus?: boolean
  children: ReactNode
}

/** A titled panel with a close button. Its content scrolls when it doesn't fit. */
export function Panel({
  id,
  title,
  closeLabel,
  onClose,
  className = '',
  takesFocus = false,
  children,
}: PanelProps) {
  const titleId = useId()
  const section = useRef<HTMLElement>(null!)
  useEffect(() => {
    if (takesFocus && isFocusFree()) section.current.focus({ preventScroll: true })
  }, [takesFocus])

  return (
    <section
      ref={section}
      tabIndex={-1}
      id={id}
      aria-labelledby={titleId}
      className={`flex min-h-0 flex-col animate-slide-in overflow-hidden rounded-panel bg-paper shadow-none! outline-none motion-reduce:animate-none max-lg:animate-slide-up ${className}`}
    >
      <header className="flex items-start justify-between gap-3 pt-5 pr-4 pl-6">
        <h2 id={titleId} className="min-w-0 pt-1 text-title leading-tight font-extrabold">
          {title}
        </h2>
        <button
          type="button"
          aria-label={closeLabel}
          onClick={onClose}
          className="pressable m-0.5 shrink-0 cursor-pointer rounded-full bg-mist p-2.5 hover:bg-ink hover:text-paper"
        >
          <svg viewBox="0 0 12 12" className="size-3" aria-hidden>
            <path d="M1 1 11 11M11 1 1 11" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </header>
      <div className="min-h-0 overflow-y-auto px-6 pt-3 pb-5">{children}</div>
    </section>
  )
}
