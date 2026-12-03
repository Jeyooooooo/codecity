import { BoxGeometry, type Ray } from 'three'
import type { Box } from './layout'

/** A 1 x 1 x 1 box standing on y = 0, so scaling y makes it grow upward. */
export const unitBox = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0)

/**
 * Write one instance's matrix. Boxes are only scaled and moved, never rotated, so setting these
 * numbers directly is much cheaper than composing thousands of matrices per frame.
 */
export function placeBox(
  matrices: { [index: number]: number },
  index: number,
  box: Box,
  height = box.height,
  lift = 0,
): void {
  const start = index * 16
  matrices[start] = box.width
  matrices[start + 5] = height
  matrices[start + 10] = box.depth
  matrices[start + 12] = box.x
  matrices[start + 13] = box.y + lift
  matrices[start + 14] = box.z
  matrices[start + 15] = 1
}

/**
 * The box a ray hits first, or null. Three.js can do this for instanced meshes, but it tests every
 * triangle and caches bounds that go stale while the buildings rise.
 */
export function pickBox(ray: Ray, boxes: Box[]): { index: number; distance: number } | null {
  const { origin, direction } = ray
  let hit: { index: number; distance: number } | null = null
  for (let i = 0; i < boxes.length; i++) {
    const box = boxes[i]
    // Where the ray enters and leaves the box along each axis
    const x1 = (box.x - box.width / 2 - origin.x) / direction.x
    const x2 = (box.x + box.width / 2 - origin.x) / direction.x
    const y1 = (box.y - origin.y) / direction.y
    const y2 = (box.y + box.height - origin.y) / direction.y
    const z1 = (box.z - box.depth / 2 - origin.z) / direction.z
    const z2 = (box.z + box.depth / 2 - origin.z) / direction.z
    const enter = Math.max(Math.min(x1, x2), Math.min(y1, y2), Math.min(z1, z2))
    const leave = Math.min(Math.max(x1, x2), Math.max(y1, y2), Math.max(z1, z2))
    if (enter <= leave && enter > 0 && (!hit || enter < hit.distance)) {
      hit = { index: i, distance: enter }
    }
  }
  return hit
}
