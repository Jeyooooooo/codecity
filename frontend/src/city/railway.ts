import type { Circle } from './coast'

export type TrackPoint = [x: number, y: number, z: number]

/** Something on the ground that trains go around: a folder, or the loose files of a folder. */
export interface Place extends Circle {
  /** Null for loose files. `order` is the position in the file list, and `y` the height of the ground. */
  folder: { path: string; order: number; y: number } | null
  /** What stands inside, if trains go there. */
  places: Place[]
}

export interface Railway {
  width: number // of the track
  tracks: TrackPoint[][]
  lines: Line[]
}

/** The closed route of one train. No other train uses its tracks. */
export interface Line {
  points: TrackPoint[] // the last one is followed by the first
  starts: number[] // the distance from the start of the route to each point
  length: number
  stops: { start: number; path: string }[] // from which distance on it goes to which folder
  freeLength: number // a shorter train never runs into its own end
}

export const CORRIDOR = 1.5 // the space between places that trains go around, in track widths

const MAX_VISITS = 40 // in one folder: the largest subfolders
const MAX_STOPS = 12 // of folders inside a folder. With more, it gets its own train.
const MIN_ROUND = 15 // around a folder, in track widths. Trains only pass by smaller ones.
const DOORS = 6 // places where a train could enter a folder
const DOOR_LENGTH = 4 // half of the track that leads inside, in track widths
const TIGHTNESS = 4 // how much trains avoid tight curves

/**
 * Trains follow the structure of the files. They visit the folders in the order of the file list. At
 * each one they go around it, or inside to visit its subfolders, and then they come out again.
 *
 * Every place has a ring of track around it. Places are packed so that the rings of neighbors touch,
 * and there, a train can change from one ring to the next without a bend.
 */
export function planRailway(root: Place, width: number): Railway {
  const network = new Network(width)
  const lines: Line[] = []
  const trips = root.places.length > 0 ? [{ place: root, yard: network.addYard(root, null) }] : []
  network.layRings()
  for (const { place, yard } of trips) {
    const first = visitingOrder(place.places)[0] ?? 0
    const trip = new Trip(network, yard.rings[first], place.folder!.path)
    visitAll(trip, place, yard, (inner) => trips.push(inner))
    lines.push(trip.finish())
  }
  return { width, tracks: network.usedTracks(), lines }
}

/** Visit the folders on one ground in their order. Large ones are left to a train of their own. */
function visitAll(
  trip: Trip,
  { places }: Place,
  yard: Yard,
  addTrip: (trip: { place: Place; yard: Yard }) => void,
) {
  for (const i of visitingOrder(places)) {
    const place = places[i]
    const inner = yard.inner[i]
    trip.headFor(place.folder!.path)
    if (inner && countStops(place) <= MAX_STOPS) {
      trip.goTo((node) => node.yard === inner, inner)
      visitAll(trip, place, inner, addTrip)
      trip.headFor(place.folder!.path)
      trip.goTo((node) => node.yard === yard, inner)
    } else {
      trip.goAround(yard.rings[i])
      if (inner) addTrip({ place, yard: inner })
    }
  }
}

/** Indexes of the folders, as in the file list. */
function visitingOrder(places: Place[]): number[] {
  return places
    .map((_, i) => i)
    .filter((i) => places[i].folder)
    .sort((a, b) => places[b].radius - places[a].radius)
    .slice(0, MAX_VISITS)
    .sort((a, b) => places[a].folder!.order - places[b].folder!.order)
}

const countStops = ({ places }: Place): number =>
  visitingOrder(places).reduce((sum, i) => sum + 1 + countStops(places[i]), 0)

// --- The network ---------------------------------------------------------------------------------

type Direction = 1 | -1

/** The tracks on the ground of one folder. */
interface Yard {
  rings: Ring[] // one around each place
  inner: (Yard | null)[] // the yards inside these places
}

interface Ring extends Circle {
  y: number
  yard: Yard
  stops: { angle: number; node: Node; sign: Direction }[] // sorted by angle
  tracks: Track[] // from each stop to the next one
}

/** Where rings touch, or where a track begins that leads into a folder or out of it. */
interface Node {
  id: number
  yard: Yard
  /** The rings it's on. A train with heading 1 follows them in the direction of `sign`. */
  rings: { ring: Ring; sign: Direction }[]
  door: { to: Node; heading: Direction; track: Track; inner: Yard } | null
}

interface Track {
  points: TrackPoint[]
  cost: number
  isUsed: boolean
}

/** A train at a node. The heading says in which of two directions it's going. */
interface State {
  node: Node
  heading: Direction
}

interface Step {
  track: Track
  isForward: boolean
  to: State
}

class Network {
  private nodeCount = 0
  private rings: Ring[] = []
  private tracks: Track[] = []

  constructor(readonly width: number) {}

  /** Plan rings around all places on the ground of a folder, and also inside of them. */
  addYard({ places, folder }: Place, rim: Circle | null): Yard {
    const { y } = folder!
    const half = (this.width * CORRIDOR) / 2
    const tolerance = this.width * 0.02
    const yard: Yard = { rings: [], inner: [] }
    const addRing = ({ x, z }: Circle, radius: number) => {
      const ring: Ring = { x, z, radius, y, yard, stops: [], tracks: [] }
      this.rings.push(ring)
      return ring
    }
    yard.rings = places.map((place) => addRing(place, place.radius + half))
    yard.rings.forEach((ring, i) => {
      for (const other of yard.rings.slice(i + 1)) {
        const [dx, dz] = [other.x - ring.x, other.z - ring.z]
        if (Math.hypot(dx, dz) > ring.radius + other.radius + tolerance) continue
        const angle = Math.atan2(dx, dz)
        this.addNode(yard, [ring, angle, 1], [other, angle + Math.PI, -1])
      }
    })
    if (rim) this.addRim(yard, rim, addRing)

    yard.inner = places.map((place, i) => {
      if (place.places.length === 0) return null
      const inner = this.addYard(place, place)
      this.addDoors(yard.rings[i], inner)
      return inner
    })
    return yard
  }

  /** Lay the tracks between the stops. All stops must be known by then. */
  layRings() {
    for (const ring of this.rings) {
      if (ring.stops.length === 0) this.addNode(ring.yard, [ring, 0, 1]) // a place to start from
      const { stops, radius } = ring
      stops.sort((a, b) => a.angle - b.angle)
      ring.tracks = stops.map(({ angle }, i) => {
        const next = i + 1 < stops.length ? stops[i + 1].angle : stops[0].angle + Math.PI * 2
        return this.addTrack(radius * (next - angle), radius, (t) =>
          pointAround(ring, angle + (next - angle) * t, radius, ring.y),
        )
      })
    }
  }

  usedTracks(): TrackPoint[][] {
    return this.tracks.filter(({ isUsed }) => isUsed).map(({ points }) => points)
  }

  /** The ring along the inside of a folder's edge. The outermost places touch it. */
  private addRim(yard: Yard, { x, z, radius }: Circle, addRing: (at: Circle, radius: number) => Ring) {
    const size = radius - (this.width * CORRIDOR) / 2
    if (yard.rings.length === 1) return // the ring around the only place is the same one
    const rim = addRing({ x, z, radius }, size)
    for (const ring of yard.rings) {
      const [dx, dz] = [ring.x - x, ring.z - z]
      if (Math.hypot(dx, dz) + ring.radius < size - this.width * 0.02) continue
      const angle = Math.atan2(dx, dz)
      this.addNode(yard, [ring, angle, 1], [rim, angle, 1])
    }
    yard.rings.push(rim)
  }

  /** Short tracks over the edge of a folder, between the ring around it and the one inside. */
  private addDoors(outside: Ring, inner: Yard) {
    const inside = inner.rings[inner.rings.length - 1]
    const reach = Math.min(0.5, (DOOR_LENGTH * this.width) / inside.radius)
    for (let i = 0; i < DOORS; i++) {
      const middle = ((i + 0.5) / DOORS) * Math.PI * 2
      for (const direction of [1, -1] as const) {
        const from = middle - reach * direction
        const turn = reach * 2 * direction
        const track = this.addTrack(outside.radius * Math.abs(turn), outside.radius, (t) => {
          const share = t * t * (3 - 2 * t)
          return pointAround(
            outside,
            from + turn * t,
            outside.radius + (inside.radius - outside.radius) * share,
            // At the edge, it's already as high as the ground inside.
            outside.y + (inside.y - outside.y) * Math.min(1, share * 2.5),
          )
        })
        const a = this.addNode(outside.yard, [outside, from, direction])
        const b = this.addNode(inner, [inside, from + turn, direction])
        a.door = { to: b, heading: 1, track, inner }
        b.door = { to: a, heading: -1, track, inner }
      }
    }
  }

  private addNode(yard: Yard, ...positions: [ring: Ring, angle: number, sign: Direction][]): Node {
    const node: Node = { id: this.nodeCount++, yard, rings: [], door: null }
    for (const [ring, angle, sign] of positions) {
      const turns = angle / (Math.PI * 2)
      node.rings.push({ ring, sign })
      ring.stops.push({ angle: (turns - Math.floor(turns)) * Math.PI * 2, node, sign })
    }
    return node
  }

  private addTrack(length: number, radius: number, pointAt: (t: number) => TrackPoint): Track {
    const steps = Math.max(1, Math.ceil(length / (this.width * 0.5)))
    const track = {
      points: Array.from({ length: steps + 1 }, (_, i) => pointAt(i / steps)),
      cost: length * (1 + (TIGHTNESS * this.width) / radius),
      isUsed: false,
    }
    this.tracks.push(track)
    return track
  }
}

const pointAround = ({ x, z }: Circle, angle: number, radius: number, y: number): TrackPoint => [
  x + Math.sin(angle) * radius,
  y,
  z + Math.cos(angle) * radius,
]

/** To the next stop of a ring. Direction 1 is the one in which angles grow. */
function stepAlong(ring: Ring, node: Node, direction: Direction): Step {
  const { stops, tracks } = ring
  const i = stops.findIndex((stop) => stop.node === node)
  const next = (i + direction + stops.length) % stops.length
  return {
    track: tracks[direction === 1 ? i : next],
    isForward: direction === 1,
    to: { node: stops[next].node, heading: (direction * stops[next].sign) as Direction },
  }
}

/** Everywhere a train can go next. Of all the doors, it only uses those of one folder. */
function stepsFrom({ node, heading }: State, through: Yard | null): Step[] {
  const steps = node.rings.map(({ ring, sign }) =>
    stepAlong(ring, node, (heading * sign) as Direction),
  )
  const { door } = node
  if (door && door.inner === through && door.heading === heading) {
    steps.push({ track: door.track, isForward: heading === 1, to: { node: door.to, heading } })
  }
  return steps
}

const keyOf = ({ node, heading }: State) => node.id * heading + (heading === 1 ? 0 : -1)

/** The best way to a state that fits (Dijkstra's algorithm). */
function findWay(from: State, isGoal: (state: State) => boolean, through: Yard | null): Step[] {
  const found = new Map<number, { cost: number; step: Step | null; before: State }>()
  found.set(keyOf(from), { cost: 0, step: null, before: from })
  const queue = new Queue<State>()
  queue.add(from, 0)
  for (let next = queue.takeFirst(); next; next = queue.takeFirst()) {
    const { item: state, priority: cost } = next
    if (cost > found.get(keyOf(state))!.cost) continue
    if (isGoal(state)) {
      const way: Step[] = []
      for (let at = found.get(keyOf(state))!; at.step; at = found.get(keyOf(at.before))!) {
        way.push(at.step)
      }
      return way.reverse()
    }
    for (const step of stepsFrom(state, through)) {
      const total = cost + step.track.cost
      const key = keyOf(step.to)
      if (total >= (found.get(key)?.cost ?? Infinity)) continue
      found.set(key, { cost: total, step, before: state })
      queue.add(step.to, total)
    }
  }
  throw new Error('The railway has separate parts') // can't happen, because the rings touch
}

/** Gives back the item with the lowest priority first (a binary heap). */
class Queue<Item> {
  private heap: { item: Item; priority: number }[] = []

  add(item: Item, priority: number) {
    const { heap } = this
    let i = heap.length
    heap.push({ item, priority })
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (heap[parent].priority <= heap[i].priority) return
      ;[heap[parent], heap[i]] = [heap[i], heap[parent]]
      i = parent
    }
  }

  takeFirst() {
    const { heap } = this
    const first = heap[0]
    const last = heap.pop()
    if (!last || heap.length === 0) return last
    heap[0] = last
    let i = 0
    for (;;) {
      let lowest = i
      for (const child of [i * 2 + 1, i * 2 + 2]) {
        if (child < heap.length && heap[child].priority < heap[lowest].priority) lowest = child
      }
      if (lowest === i) return first
      ;[heap[lowest], heap[i]] = [heap[i], heap[lowest]]
      i = lowest
    }
  }
}

// --- The route of a train ------------------------------------------------------------------------

class Trip {
  private start: State
  private at: State
  private steps: { step: Step; path: string }[] = []

  constructor(
    private network: Network,
    private firstRing: Ring,
    private path: string,
  ) {
    const { node, sign } = firstRing.stops[0]
    this.at = this.start = { node, heading: sign }
  }

  headFor(path: string) {
    this.path = path
  }

  goTo(isGoal: (node: Node) => boolean, through: Yard | null = null) {
    this.take(findWay(this.at, ({ node }) => isGoal(node), through))
  }

  /** Go to the ring around a place and, if it's large enough, once around it. */
  goAround(ring: Ring) {
    this.goTo((node) => node.rings.some((on) => on.ring === ring))
    if (ring.radius * Math.PI * 2 >= MIN_ROUND * this.network.width) this.circle(ring)
  }

  /** Return to the start. */
  finish(): Line {
    const start = keyOf(this.start)
    this.take(findWay(this.at, (state) => keyOf(state) === start, null))
    if (this.steps.length === 0) this.circle(this.firstRing)
    return createLine(this.steps, this.network.width)
  }

  private circle(ring: Ring) {
    const { sign } = this.at.node.rings.find((on) => on.ring === ring)!
    const direction = (this.at.heading * sign) as Direction
    for (let i = 0; i < ring.stops.length; i++) this.take([stepAlong(ring, this.at.node, direction)])
  }

  private take(way: Step[]) {
    for (const step of way) {
      this.steps.push({ step, path: this.path })
      this.at = step.to
    }
  }
}

function createLine(steps: { step: Step; path: string }[], width: number): Line {
  const points: TrackPoint[] = []
  const starts: number[] = []
  const stops: Line['stops'] = []
  let length = 0
  for (const { step, path } of steps) {
    step.track.isUsed = true
    if (stops[stops.length - 1]?.path !== path) stops.push({ start: length, path })
    const along = step.isForward ? step.track.points : [...step.track.points].reverse()
    for (let i = 1; i < along.length; i++) {
      const distance = distanceBetween(along[i - 1], along[i])
      if (distance < 1e-6) continue
      points.push(along[i - 1])
      starts.push(length)
      length += distance
    }
  }
  return { points, starts, length, stops, freeLength: findFreeLength(points, starts, length, width) }
}

/** The shortest way after which the route comes back to a place that it just left. */
function findFreeLength(points: TrackPoint[], starts: number[], length: number, width: number) {
  const cells = new Map<string, number[]>()
  const cellOf = (value: number) => Math.floor(value / width)
  points.forEach(([x, , z], i) => {
    const key = `${cellOf(x)},${cellOf(z)}`
    const cell = cells.get(key)
    if (cell) cell.push(i)
    else cells.set(key, [i])
  })
  let shortest = length
  points.forEach((point, i) => {
    for (const dx of [-1, 0, 1]) {
      for (const dz of [-1, 0, 1]) {
        for (const j of cells.get(`${cellOf(point[0]) + dx},${cellOf(point[2]) + dz}`) ?? []) {
          const way = (starts[j] - starts[i] + length) % length
          if (way < width * 4 || way >= shortest) continue
          if (distanceBetween(point, points[j]) < width * 0.9) shortest = way
        }
      }
    }
  })
  return shortest
}

const distanceBetween = (a: TrackPoint, b: TrackPoint) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** The position after some distance along the route. */
export function pointOn({ points, starts, length }: Line, distance: number): TrackPoint {
  const along = ((distance % length) + length) % length
  let low = 0
  let high = points.length - 1
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (starts[middle] <= along) low = middle
    else high = middle - 1
  }
  const end = low + 1 < points.length ? starts[low + 1] : length
  const share = (along - starts[low]) / (end - starts[low])
  const [from, to] = [points[low], points[(low + 1) % points.length]]
  return [
    from[0] + (to[0] - from[0]) * share,
    from[1] + (to[1] - from[1]) * share,
    from[2] + (to[2] - from[2]) * share,
  ]
}

/** The folder that a train is going to, or around. */
export function destinationAt({ stops, length }: Line, distance: number): string {
  const along = ((distance % length) + length) % length
  return stops.reduce((last, stop) => (stop.start <= along ? stop : last)).path
}
