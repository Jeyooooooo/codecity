const SAMPLES = 180
const WIDEN = 4 // samples to each side
const SMOOTH_PASSES = 14

/**
 * The shape of the island: the distance from the center to the coast, at evenly spaced angles. It
 * follows what stands on the island, so a few large neighborhoods don't leave a lot of empty land.
 */
export type Coast = number[]

export interface Circle {
  x: number
  z: number
  radius: number
}

export function drawCoast(circles: Circle[], margin: number): Coast {
  const needed = Array.from({ length: SAMPLES }, (_, i) => {
    const angle = coastAngle(i)
    return Math.max(
      margin * 2,
      ...circles.map((circle) => farEdge(circle.x, circle.z, circle.radius + margin, angle)),
    )
  })
  const at = (values: Coast, i: number) => values[(i + SAMPLES) % SAMPLES]

  // Widen the capes a little, and then round everything off.
  let coast = needed.map((_, i) => {
    let widest = 0
    for (let offset = -WIDEN; offset <= WIDEN; offset++) {
      widest = Math.max(widest, at(needed, i + offset))
    }
    return widest
  })
  for (let pass = 0; pass < SMOOTH_PASSES; pass++) {
    const last = coast
    coast = last.map((value, i) =>
      Math.max(needed[i], (at(last, i - 2) + at(last, i - 1) + value + at(last, i + 1) + at(last, i + 2)) / 5),
    )
  }
  return coast
}

export const coastAngle = (i: number) => (i / SAMPLES) * Math.PI * 2

/** The distance to the coast in any direction. Angles are measured like Math.atan2(x, z). */
export function coastDistance(coast: Coast, angle: number): number {
  const turns = angle / (Math.PI * 2)
  const position = (turns - Math.floor(turns)) * SAMPLES
  const i = Math.floor(position)
  const next = coast[(i + 1) % SAMPLES]
  return coast[i % SAMPLES] + (next - coast[i % SAMPLES]) * (position - i)
}

/** Where a ray from the origin leaves a circle, or 0 if it misses. */
function farEdge(x: number, z: number, radius: number, angle: number): number {
  const along = x * Math.sin(angle) + z * Math.cos(angle)
  const aside = x * x + z * z - along * along
  return aside > radius * radius ? 0 : along + Math.sqrt(radius * radius - aside)
}
