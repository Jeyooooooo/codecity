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
      className={`flex min-h-0 flex-col rounded border border-survey bg-plan-deep outline-none ${className}`}
    >
      <header className="flex items-start justify-between gap-3 border-b border-survey/40 py-2.5 pr-2 pl-4">
        <h2 id={titleId} className="min-w-0 pt-0.5 text-lead font-semibold font-stretch-expanded">
          {title}
        </h2>
        <button
          type="button"
          aria-label={closeLabel}
          onClick={onClose}
          className="shrink-0 cursor-pointer rounded p-2 text-survey hover:text-model"
        >
          <svg viewBox="0 0 12 12" className="size-3" aria-hidden>
            <path d="M1 1 11 11M11 1 1 11" stroke="currentColor" strokeWidth="1.5" />
          </svg>
        </button>
      </header>
      <div className="min-h-0 overflow-y-auto px-4 py-3">{children}</div>
    </section>
  )
}
