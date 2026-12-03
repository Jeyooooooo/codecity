import {
  hierarchy,
  treemap,
  treemapSquarify,
  type HierarchyNode,
  type HierarchyRectangularNode,
} from 'd3-hierarchy'
import { scaleSqrt } from 'd3-scale'
import type { DirNode, FileNode, TreeNode } from '../types/analysis'

// Distances are in world units. Every file gets a treemap cell of about 1 x 1.
const STREET = 0.22 // gap between neighbors
const MARGIN = 0.3 // platform edge around a folder's contents
const LABEL_MARGIN = 0.55 // wider front edge, where the folder name goes
const MIN_FOOTPRINT = 0.35 // shortest side of a building
const MAX_FOOTPRINT = 1
const MAX_FOOTPRINT_RATIO = 1.5 // keeps buildings from becoming long walls

const MAX_LAYOUT_PASSES = 30
const ENOUGH_LAND = 0.85 // share of the ideal building land that every folder must get

export const PLINTH_STEP = 0.12 // each nested folder stands this much higher
const STOREY_HEIGHT = 0.3
const MIN_BUILDING_HEIGHT = 0.08

/** A box standing on the ground plane. x and z are its center, y is its underside. */
export interface Box {
  x: number
  y: number
  z: number
  width: number
  height: number
  depth: number
}

export interface Building extends Box {
  file: FileNode
  district: number // index into CityLayout.districts
}

export interface District extends Box {
  path: string
  name: string
  labelMargin: number // depth of the front edge that holds the name
}

/**
 * Height grows with the square root of the line count, so a file with 4 times the lines is
 * twice as tall. "1 storey = N lines" is exact for the first storey. Use linesAt for the rest.
 */
export interface HeightScale {
  linesPerStorey: number
  storeyHeight: number
  heightOf: (lines: number) => number
  maxStoreys: number // of the tallest building
  linesAt: (storeys: number) => number
}

export interface CityLayout {
  width: number
  depth: number
  maxHeight: number // from the ground to the highest roof
  buildings: Building[]
  districts: District[] // parents come before the folders inside them
  heightScale: HeightScale
}

type Cell = HierarchyRectangularNode<TreeNode>

export function buildCityLayout(tree: DirNode): CityLayout {
  const { cells, labelMargin } = layOutCells(tree)
  const side = cells.x1

  const maxLines = Math.max(0, ...cells.leaves().map((cell) => fileLines(cell.data)))
  const heightScale = createHeightScale(maxLines, side)

  const buildings: Building[] = []
  const districts: District[] = []
  const districtIndex = new Map<Cell, number>()
  cells.eachBefore((cell) => {
    const box = {
      x: (cell.x0 + cell.x1) / 2 - side / 2,
      z: (cell.y0 + cell.y1) / 2 - side / 2,
      y: cell.depth * PLINTH_STEP,
      width: cell.x1 - cell.x0,
      depth: cell.y1 - cell.y0,
    }
    if (cell.data.type === 'dir') {
      districtIndex.set(cell, districts.length)
      districts.push({
        ...box,
        height: PLINTH_STEP,
        path: cell.data.path,
        name: cell.data.name,
        labelMargin: labelMargin(cell),
      })
    } else {
      buildings.push({
        ...box,
        width: Math.min(box.width, box.depth * MAX_FOOTPRINT_RATIO, MAX_FOOTPRINT),
        depth: Math.min(box.depth, box.width * MAX_FOOTPRINT_RATIO, MAX_FOOTPRINT),
        height: heightScale.heightOf(cell.data.lines),
        file: cell.data,
        district: districtIndex.get(cell.parent!)!,
      })
    }
  })

  return {
    width: side,
    depth: side,
    maxHeight: Math.max(PLINTH_STEP, ...buildings.map((b) => b.y + b.height)),
    buildings,
    districts,
    heightScale,
  }
}

/**
 * Tile the city, then give more land to the cells that came out cramped, and repeat until all fit.
 * Two things are only known after tiling: how much land a folder loses to its platform edges (a
 * long, thin one loses the most), and whether a file became a sliver beside a huge folder.
 */
function layOutCells(tree: DirNode) {
  const root = hierarchy<TreeNode>(tree, (node) => (node.type === 'dir' ? node.children : null))
  root.count() // sets each value to its number of files, which labelMargin needs
  const rootMargin = Math.max(0.9, Math.sqrt(root.value!) * 0.045)
  // The repo name on the base grows with the city, so it stays readable from far away.
  const labelMargin = (cell: { depth: number }) => (cell.depth === 0 ? rootMargin : LABEL_MARGIN)

  /**
   * The area a file or folder needs, including its platform edges and half the street around it.
   * A plain treemap only adds up the files, so the edges of deeply nested folders would squeeze
   * their buildings to nothing.
   */
  const cellArea = (node: HierarchyNode<TreeNode>) => {
    if (!node.children) return 1
    const contents = Math.sqrt(sumValues(node.children))
    return (contents + 2 * MARGIN) * (contents + MARGIN + labelMargin(node))
  }

  const extraLand = new Map<unknown, number>()
  const tile = treemap<TreeNode>()
    .tile(fillingSquarify)
    .paddingInner(STREET)
    .paddingTop(MARGIN)
    .paddingLeft(MARGIN)
    .paddingRight(MARGIN)
    .paddingBottom(labelMargin)

  for (let pass = 1; ; pass++) {
    root.eachAfter((node) => {
      // d3 types `value` as read-only, but it's the documented input of the treemap.
      ;(node as { value: number }).value =
        cellArea(node) * (extraLand.get(node) ?? 1)
    })
    root.sort((a, b) => b.value! - a.value! || a.data.name.localeCompare(b.data.name))
    const side = Math.sqrt(root.value!)
    const cells = tile.size([side, side])(root)

    let allFit = true
    const giveLand = (cell: Cell, factor: number) => {
      allFit = false
      extraLand.set(cell, (extraLand.get(cell) ?? 1) * factor)
    }
    cells.each((cell) => {
      if (!cell.children) {
        if (Math.min(cell.x1 - cell.x0, cell.y1 - cell.y0) < MIN_FOOTPRINT) giveLand(cell, 1.3)
        return
      }
      const width = cell.x1 - cell.x0 - 2 * MARGIN + STREET
      const depth = cell.y1 - cell.y0 - MARGIN - labelMargin(cell) + STREET
      const share = (Math.max(0, width) * Math.max(0, depth)) / sumValues(cell.children)
      if (share < ENOUGH_LAND) giveLand(cell, Math.min(1.3, 1 / Math.max(share, 0.01)))
    })
    if (allFit || pass === MAX_LAYOUT_PASSES) return { cells, labelMargin }
  }
}

const fileLines = (node: TreeNode) => (node.type === 'file' ? node.lines : 0)

const sumValues = (nodes: readonly { value?: number }[]) =>
  nodes.reduce((sum, node) => sum + node.value!, 0)

/**
 * d3's squarified tiling, made to fill the folder completely. It expects a folder's value to equal
 * the sum of its children, but ours is larger because it includes the platform edges.
 */
function fillingSquarify(cell: Cell, x0: number, y0: number, x1: number, y1: number): void {
  const node = cell as { value: number }
  const area = node.value
  node.value = sumValues(cell.children!)
  treemapSquarify(cell, x0, y0, x1, y1)
  node.value = area
}

/** Pick the smallest round "lines per storey" that keeps the tallest building in proportion. */
function createHeightScale(maxLines: number, citySide: number): HeightScale {
  const storeyLimit = Math.min(8, Math.max(2.5, citySide * 0.2)) / STOREY_HEIGHT
  let linesPerStorey = 10
  for (let step = 0; maxLines / linesPerStorey > storeyLimit ** 2; step++) {
    linesPerStorey *= step % 3 === 1 ? 2.5 : 2 // 10, 20, 50, 100, 200, 500, ...
  }
  const scale = scaleSqrt().domain([0, linesPerStorey]).range([0, STOREY_HEIGHT])
  return {
    linesPerStorey,
    storeyHeight: STOREY_HEIGHT,
    heightOf: (lines) => Math.max(MIN_BUILDING_HEIGHT, scale(lines)),
    maxStoreys: Math.sqrt(maxLines / linesPerStorey),
    linesAt: (storeys) => linesPerStorey * storeys ** 2,
  }
}
