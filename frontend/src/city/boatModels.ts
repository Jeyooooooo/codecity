/** Five kinds of boats, each one unit long and pointing to +x, with its wake behind it. */
import { BoxGeometry, type BufferGeometry } from 'three'
import { boats, lights } from '../theme'
import { assemble, box, fromAbove, mirrored, triangles, type Corners, type Part } from './parts'
import { createRandom } from './random'

type Corner = [number, number, number]

/**
 * A hull from the outline of its deck, from the stern to the tip of the bow (one side only). The keel
 * below is narrower and shorter, so the sides slope.
 */
function hull(outline: Corners, height: number, color: string, deck: string): Part[] {
  const left = mirrored(outline).reverse()
  const top = ([x, z]: [number, number]): Corner => [x, height, z]
  const bottom = ([x, z]: [number, number]): Corner => [x * 0.85, 0, z * 0.55]
  const sides = [outline, left].flatMap((side) =>
    side.slice(1).flatMap((point, i): Corner[] => {
      const before = side[i]
      return [top(before), top(point), bottom(point), top(before), bottom(point), bottom(before)]
    }),
  )
  const [right, other] = [outline[0], left[0]]
  const stern: Corner[] = [top(right), top(other), bottom(other), top(right), bottom(other), bottom(right)]
  return [
    [color, triangles(...sides, ...stern)],
    [deck, fromAbove([...outline, ...mirrored(outline.slice(0, -1))], height - 0.012, 0.012)],
  ]
}

/** Foam behind the stern, spreading as it goes */
const wake = (from: number, width: number, length: number, spread: number): Part[] =>
  [-1, 1].map((side): Part => [
    boats.wake,
    triangles(
      [from, 0.01, side * width * 0.5],
      [from - 0.06, 0.01, side * width],
      [from - length, 0.01, side * spread],
    ),
  ])

/** Lamps that shine at night */
const lamp = (x: number, y: number, z = 0, color: string = lights.mast): Part => [
  color,
  box([0.03, 0.03, 0.03], x, y, z),
  { glow: color },
]
const windows = (size: [number, number, number], x: number, y: number): Part => [
  boats.glass,
  box(size, x, y, 0),
  { glow: lights.window },
]

/** A box at an angle, from one end to the other in the side view */
function beam(color: string, [x1, y1]: [number, number], [x2, y2]: [number, number], thickness: number): Part {
  const length = Math.hypot(x2 - x1, y2 - y1)
  const geometry = new BoxGeometry(length, thickness, thickness)
    .rotateZ(Math.atan2(y2 - y1, x2 - x1))
    .translate((x1 + x2) / 2, (y1 + y2) / 2, 0)
  return [color, geometry]
}

function sailboat(): BufferGeometry {
  const { hull: color, deck, sail, jib } = boats.sailboat
  return assemble([
    ...hull([[-0.45, 0.2], [-0.1, 0.22], [0.3, 0.16], [0.62, 0]], 0.2, color, deck),
    [boats.metal, box([0.025, 1, 0.025], 0.02, 0.75, 0)],
    [sail, triangles([0.02, 0.3, 0], [0.02, 1.25, 0], [-0.5, 0.34, 0.12]), { glow: lights.sail }],
    [jib, triangles([0.09, 0.3, 0], [0.09, 1.08, 0], [0.56, 0.3, 0.08]), { glow: lights.sail }],
    lamp(0.02, 1.26),
    ...wake(-0.42, 0.2, 0.9, 0.42),
  ])
}

function fishingBoat(): BufferGeometry {
  const { hull: color, deck, cabin, roof } = boats.fishing
  return assemble([
    ...hull([[-0.46, 0.2], [-0.1, 0.22], [0.28, 0.18], [0.56, 0]], 0.24, color, deck),
    [cabin, box([0.24, 0.2, 0.26], 0.12, 0.34, 0)],
    windows([0.245, 0.06, 0.265], 0.12, 0.38),
    [roof, box([0.28, 0.03, 0.3], 0.12, 0.455, 0)],
    [boats.metal, box([0.022, 0.7, 0.022], -0.08, 0.59, 0)],
    beam(boats.metal, [-0.44, 0.4], [-0.08, 0.9], 0.018), // the boom that lifts the nets
    [boats.crates[0], box([0.1, 0.08, 0.12], -0.33, 0.28, 0.06)],
    [boats.crates[1], box([0.09, 0.07, 0.1], -0.22, 0.275, -0.07)],
    lamp(-0.08, 0.95),
    ...wake(-0.42, 0.2, 0.8, 0.4),
  ])
}

function ferry(): BufferGeometry {
  const { hull: color, deck, funnel } = boats.ferry
  return assemble([
    ...hull([[-0.5, 0.2], [0.2, 0.2], [0.42, 0.14], [0.56, 0]], 0.14, color, deck),
    [deck, box([0.72, 0.12, 0.34], -0.06, 0.2, 0)],
    windows([0.725, 0.045, 0.345], -0.06, 0.215),
    [deck, box([0.46, 0.1, 0.28], -0.12, 0.31, 0)],
    windows([0.465, 0.04, 0.285], -0.12, 0.32),
    [deck, box([0.12, 0.07, 0.3], 0.1, 0.395, 0)], // the bridge
    windows([0.125, 0.025, 0.305], 0.1, 0.405),
    [funnel, box([0.1, 0.12, 0.08], -0.26, 0.42, 0)],
    [boats.metal, box([0.104, 0.025, 0.084], -0.26, 0.47, 0)],
    lamp(0.1, 0.45),
    ...wake(-0.48, 0.24, 0.9, 0.5),
  ])
}

function motorboat(): BufferGeometry {
  const { hull: color, deck, seats } = boats.motorboat
  return assemble([
    ...hull([[-0.45, 0.16], [0, 0.18], [0.32, 0.13], [0.6, 0]], 0.13, color, deck),
    [boats.glass, new BoxGeometry(0.014, 0.1, 0.26).rotateZ(0.6).translate(0.15, 0.17, 0)], // the windshield
    [seats, box([0.16, 0.05, 0.24], -0.15, 0.15, 0)],
    [seats, box([0.04, 0.09, 0.24], -0.24, 0.17, 0)],
    [boats.metal, box([0.06, 0.12, 0.07], -0.47, 0.1, 0)], // the engine
    lamp(0.3, 0.15, 0, lights.tail),
    ...wake(-0.48, 0.16, 2, 0.6), // it's fast
  ])
}

function containerShip(): BufferGeometry {
  const { hull: color, deck, bridge } = boats.ship
  const random = createRandom(5)
  const containers: Part[] = []
  for (let bay = 0; bay < 8; bay++) {
    for (const z of [-0.055, 0.055]) {
      const stack = 1 + Math.floor(random() * 2.2)
      for (let level = 0; level < stack; level++) {
        const paint = boats.containers[Math.floor(random() * boats.containers.length)]
        containers.push([paint, box([0.068, 0.046, 0.1], -0.27 + bay * 0.075, 0.125 + level * 0.05, z)])
      }
    }
  }
  return assemble([
    ...hull([[-0.5, 0.13], [0.3, 0.13], [0.42, 0.1], [0.53, 0]], 0.1, color, deck),
    ...containers,
    [bridge, box([0.1, 0.2, 0.24], -0.41, 0.2, 0)],
    windows([0.105, 0.03, 0.245], -0.41, 0.27),
    [boats.containers[0], box([0.05, 0.07, 0.06], -0.46, 0.335, 0)], // the funnel
    lamp(-0.41, 0.32, 0.1, lights.left),
    lamp(-0.41, 0.32, -0.1, lights.right),
    lamp(0.5, 0.13),
    ...wake(-0.48, 0.16, 0.6, 0.3),
  ])
}

export const BOAT_MODELS = {
  sailboat: sailboat(),
  fishing: fishingBoat(),
  ferry: ferry(),
  motorboat: motorboat(),
  ship: containerShip(),
}
