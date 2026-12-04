import { hierarchy, pack, type HierarchyCircularNode } from 'd3-hierarchy'
import { scaleSqrt } from 'd3-scale'
import type { DirNode, FileNode, TreeNode } from '../types/analysis'
import { drawCoast, type Coast } from './coast'
import { kindOf, KINDS, type Kind } from './kinds'
import { CORRIDOR, planRailway, type Place, type Railway } from './railway'
import { createRandom, hashText } from './random'

// Distances are in world units.
const PLOT_RADIUS = 0.74 // the land around every building
const GARDEN = 0.14 // extra space between plots
const NEIGHBORHOOD_GAP = 0.45 // space between folders, and inside their edge
// Trains go inside folders that are large enough, compared to the track and to the whole repository.
const MIN_TRAIN_SPACE = 6
const MIN_TRAIN_SHARE = 0.06
export const TERRACE_HEIGHT = 0.16 // each nested folder stands this much higher
export const FLOOR_HEIGHT = 0.3

/** Footprints, as width and depth. They fit on a plot at any angle. */
const FOOTPRINTS: Record<Kind, [number, number]> = {
  code: [0.86, 0.8],
  tests: [1.05, 0.74],
  docs: [0.92, 0.7],
  data: [0.84, 0.84],
}

/** How far each kind of roof rises above the walls. Only the walls stand for lines of code. */
export const ROOF_HEIGHTS: Record<Kind, number> = { code: 0.14, tests: 0.2, docs: 0.3, data: 0.14 }

export interface Building {
  file: FileNode
  kind: Kind
  x: number
  y: number // where the walls start
  z: number
  width: number
  depth: number
  height: number // of the walls
  roof: number
  angle: number // rotation around the vertical axis
  wallColor: string
  roofColor: string
  district: number // index into CityLayout.districts
}

/** A folder: a round neighborhood on its own terrace. */
export interface District {
  path: string
  name: string
  x: number
  y: number // its surface
  z: number
  radius: number
  depth: number // 0 for the repository itself
  plots: { x: number; z: number; radius: number; isFolder: boolean }[] // what stands on it
}

/**
 * Height grows with the square root of the line count, so a file with 4 times the lines is
 * twice as tall. "1 floor = N lines" is exact for the first floor. Use linesAt for the rest.
 */
export interface HeightScale {
  linesPerFloor: number
  heightOf: (lines: number) => number
  maxFloors: number // of the tallest building
  linesAt: (floors: number) => number
}

export interface CityLayout {
  radius: number // of the widest part of the island
  coast: Coast
  maxHeight: number // from the water to the highest roof
  buildings: Building[]
  districts: District[] // parents come before the folders inside them
  heightScale: HeightScale
  railway: Railway
}

/** What gets its own piece of land: a file, a folder, or the loose files next to the subfolders. */
interface Plot {
  node: TreeNode | null // null for loose files
  depth: number
  order: number // in the file list
  children?: Plot[]
  hasTrains?: boolean // between its children
}

/**
 * Circles packed inside circles. Every file gets the same amount of land, so the island grows with
 * the number of files instead of squeezing them.
 */
export function buildCityLayout(tree: DirNode): CityLayout {
  const fileCount = Math.max(1, countFiles(tree))
  // Larger islands are seen from farther away, so they get larger trains.
  const trackWidth = 0.32 + Math.sqrt(fileCount) * 0.018
  const filesForTrains = Math.max(fileCount * MIN_TRAIN_SHARE, (trackWidth * MIN_TRAIN_SPACE) ** 2)
  const root = hierarchy<Plot>(divideLand(tree, 0, 0, filesForTrains))
    .count() // number of files
    // The first ones are placed in the middle: the largest folders, and then the tallest files.
    .sort((a, b) => b.value! - a.value! || lines(b.data) - lines(a.data))
  const circles = pack<Plot>()
    .radius(() => PLOT_RADIUS)
    .padding(({ data, children }) => {
      if (data.hasTrains) return trackWidth * CORRIDOR
      return children?.some((child) => child.children) ? NEIGHBORHOOD_GAP : GARDEN
    })(root)

  const maxLines = Math.max(0, ...circles.leaves().map((leaf) => lines(leaf.data)))
  const heightScale = createHeightScale(maxLines, circles.r)
  const center = balancePoint(circles.children ?? [circles])

  const buildings: Building[] = []
  const districts: District[] = []
  const districtIndex = new Map<unknown, number>()
  const place = (circle: HierarchyCircularNode<Plot>) => ({
    x: circle.x - center.x,
    z: circle.y - center.y,
    radius: circle.r,
  })
  circles.eachBefore((circle) => {
    const { data, parent } = circle
    const { node, depth } = data
    if (!node) return
    if (node.type === 'dir') {
      const plots = circle.children?.flatMap((child) => (child.data.node ? [child] : child.children!))
      districtIndex.set(circle, districts.length)
      districts.push({
        ...place(circle),
        path: node.path,
        name: node.name,
        y: groundOf(data),
        depth,
        plots: (plots ?? []).map((child) => ({
          ...place(child),
          isFolder: child.data.node!.type === 'dir',
        })),
      })
    } else {
      const { x, z } = place(circle)
      buildings.push({
        x,
        z,
        ...designBuilding(node, Math.atan2(circle.x - parent!.x, circle.y - parent!.y)),
        y: depth * TERRACE_HEIGHT,
        height: heightScale.heightOf(node.lines),
        district: districtIndex.get(parent!.data.node ? parent : parent!.parent)!,
      })
    }
  })

  const toPlace = (circle: HierarchyCircularNode<Plot>): Place => {
    const { node, order, hasTrains } = circle.data
    return {
      ...place(circle),
      folder: node && { path: node.path, order, y: groundOf(circle.data) },
      places: hasTrains ? (circle.children ?? []).map(toPlace) : [],
    }
  }
  const island = toPlace(circles)
  const beach = 0.7 + Math.sqrt(fileCount) * 0.02
  const coast = drawCoast(island.places, beach + trackWidth * (CORRIDOR / 2 + 0.5))
  return {
    radius: Math.max(...coast),
    coast,
    maxHeight: Math.max(TERRACE_HEIGHT, ...buildings.map((b) => b.y + b.height + b.roof)),
    buildings,
    districts,
    heightScale,
    railway: planRailway(island, trackWidth),
  }
}

const countFiles = (node: TreeNode): number =>
  node.type === 'file' ? 1 : node.children.reduce((sum, child) => sum + countFiles(child), 0)

/** The height of the ground inside a folder. */
const groundOf = ({ depth }: Plot) => (depth + 1) * TERRACE_HEIGHT

/** Folders with enough files have trains between the subfolders. The files next to these stand together. */
function divideLand(folder: DirNode, depth: number, order: number, filesForTrains: number): Plot {
  const plots = folder.children.map((node, i): Plot => {
    return node.type === 'dir'
      ? divideLand(node, depth + 1, i, filesForTrains)
      : { node, depth: depth + 1, order: i }
  })
  const subfolders = plots.filter((plot) => plot.node!.type === 'dir')
  const hasTrains = depth === 0 || (subfolders.length > 0 && countFiles(folder) >= filesForTrains)
  if (!hasTrains) return { node: folder, depth, order, children: plots }
  const files = plots.filter((plot) => plot.node!.type === 'file')
  const looseFiles = { node: null, depth, order: plots.length, children: files }
  return {
    node: folder,
    depth,
    order,
    hasTrains,
    children: files.length > 0 ? [...subfolders, looseFiles] : subfolders,
  }
}

/** The middle of the land that's used, which isn't always the middle of the circle around it. */
function balancePoint(circles: HierarchyCircularNode<Plot>[]) {
  const area = circles.reduce((sum, { r }) => sum + r * r, 0)
  return {
    x: circles.reduce((sum, { x, r }) => sum + x * r * r, 0) / area,
    y: circles.reduce((sum, { y, r }) => sum + y * r * r, 0) / area,
  }
}

const lines = ({ node }: Plot) => (node?.type === 'file' ? node.lines : 0)

/** Buildings face the middle of their neighborhood, with small differences between them. */
function designBuilding(file: FileNode, towardEdge: number) {
  const kind = kindOf(file)
  const random = createRandom(hashText(file.path))
  const pick = (options: string[]) => options[Math.floor(random() * options.length)]
  const [width, depth] = FOOTPRINTS[kind]
  const size = 0.88 + random() * 0.12
  return {
    file,
    kind,
    width: width * size,
    depth: depth * size,
    roof: ROOF_HEIGHTS[kind],
    angle: towardEdge + (random() - 0.5) * 0.3,
    wallColor: pick(KINDS[kind].walls),
    roofColor: pick(KINDS[kind].roofs),
  }
}

/** Pick the smallest round "lines per floor" that keeps the tallest building in proportion. */
function createHeightScale(maxLines: number, cityRadius: number): HeightScale {
  const floorLimit = Math.min(9, Math.max(2.7, cityRadius * 0.35)) / FLOOR_HEIGHT
  let linesPerFloor = 10
  for (let step = 0; maxLines / linesPerFloor > floorLimit ** 2; step++) {
    linesPerFloor *= step % 3 === 1 ? 2.5 : 2 // 10, 20, 50, 100, 200, 500, ...
  }
  const scale = scaleSqrt().domain([0, linesPerFloor]).range([0, FLOOR_HEIGHT])
  return {
    linesPerFloor,
    heightOf: (count) => Math.max(FLOOR_HEIGHT, scale(count)),
    maxFloors: Math.max(1, Math.sqrt(maxLines / linesPerFloor)),
    linesAt: (floors) => linesPerFloor * floors ** 2,
  }
}
