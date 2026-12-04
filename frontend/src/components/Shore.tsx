/** Edges between the parts of the home page. Each is as wide as the page and meets the part below. */

const SHARED = {
  viewBox: '0 0 1440 120',
  preserveAspectRatio: 'none',
  'aria-hidden': true,
  className: 'pointer-events-none absolute inset-x-0 bottom-full -mb-px h-24 w-full max-lg:h-14',
} as const

/**
 * Where the sea meets the beach. The tide comes in and goes out again as the page scrolls. The sand
 * reaches further down than the water ever does, so no water shows at the edge below.
 */
export const Shore = () => (
  <svg {...SHARED} className={`shore overflow-visible ${SHARED.className}`}>
    <path
      d="M0 38C150 8 300 4 470 34S800 92 985 62 1290 2 1440 30V112H0z"
      className="tide-far fill-[var(--shallows,theme(colors.shallows))]"
    />
    <path
      d="M0 62C160 30 310 30 480 58S810 108 990 82 1300 30 1440 54V112H0z"
      className="tide-near fill-[var(--foam,theme(colors.paper))]"
    />
    <path
      d="M0 72C160 42 310 40 480 68S810 116 990 92 1300 42 1440 64V142H0z"
      className="fill-[var(--sand,theme(colors.sand))]"
    />
  </svg>
)

/** Where the beach meets the land behind it */
export const Dunes = () => (
  <svg {...SHARED}>
    <path
      d="M0 92C210 120 350 40 590 48S930 112 1130 88 1360 34 1440 46V120H0z"
      className="fill-[var(--meadow,theme(colors.meadow))]"
    />
  </svg>
)
