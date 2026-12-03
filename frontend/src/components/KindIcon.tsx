import { KINDS, type Kind } from '../city/kinds'

/** A small drawing of each kind of building, in its colors. */
export function KindIcon({ kind, className = 'h-7 w-6' }: { kind: Kind; className?: string }) {
  const { walls, roofs, glass } = KINDS[kind]
  const [wall, roof] = [walls[0], roofs[0]]
  return (
    <svg viewBox="0 0 24 28" className={`shrink-0 ${className}`} aria-hidden>
      {kind === 'code' && (
        <>
          <path d="M8 2h8v3H8z" fill={wall} />
          <path d="M5 5h14v23H5z" fill={wall} />
          <path
            d="M7.5 8h3v2.5h-3zM13.5 8h3v2.5h-3zM7.5 13h3v2.5h-3zM13.5 13h3v2.5h-3zM7.5 18h3v2.5h-3zM13.5 18h3v2.5h-3zM7.5 23h3v2.5h-3zM13.5 23h3v2.5h-3z"
            fill={glass}
          />
        </>
      )}
      {kind === 'tests' && (
        <>
          <path d="M1 17v-7l7.3 7v-7l7.3 7v-7l7.4 7v11H1z" fill={wall} />
          <path d="M4 20h4v4H4zM10 20h4v4h-4zM16 20h4v4h-4z" fill={glass} />
        </>
      )}
      {kind === 'docs' && (
        <>
          <path d="M4 16h16v12H4z" fill={walls[1]} />
          <path d="M12 6 24 17H0z" fill={roof} />
          <path d="M7 19h3.5v4H7zM13.5 19H17v4h-3.5z" fill={glass} />
        </>
      )}
      {kind === 'data' && (
        <>
          <path d="M3 13h18v15H3z" fill={wall} />
          <path d="M12 8l9 5H3z" fill={walls[1]} />
          <path d="M3 17.5h18v1H3zM3 22.5h18v1H3z" fill={glass} />
        </>
      )}
    </svg>
  )
}
