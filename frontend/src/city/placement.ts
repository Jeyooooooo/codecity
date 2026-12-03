import type { Ray } from 'three'
import type { Building } from './layout'

/**
 * Write one instance's matrix: scaled, turned around the vertical axis, and moved. Setting these
 * numbers directly is much cheaper than composing thousands of matrices per frame.
 */
export function placeBuilding(
  matrices: { [index: number]: number },
  slot: number,
  building: Building,
  height: number,
  lift: number,
): void {
  const start = slot * 16
  const sin = Math.sin(building.angle)
  const cos = Math.cos(building.angle)
  matrices[start] = building.width * cos
  matrices[start + 2] = -building.width * sin
  matrices[start + 5] = height
  matrices[start + 8] = building.depth * sin
  matrices[start + 10] = building.depth * cos
  matrices[start + 12] = building.x
  matrices[start + 13] = building.y + lift
  matrices[start + 14] = building.z
  matrices[start + 15] = 1
}

/**
 * The building a ray hits first, or null. Three.js can do this for instanced meshes, but it tests
 * every triangle and caches bounds that go stale while the buildings rise.
 */
export function pickBuilding(
  ray: Ray,
  buildings: Building[],
): { index: number; distance: number } | null {
  const { origin, direction } = ray
  let hit: { index: number; distance: number } | null = null
  buildings.forEach((building, index) => {
    // Skip buildings that the ray clearly passes by.
    const dx = building.x - origin.x
    const dz = building.z - origin.z
    const across = dx * direction.z - dz * direction.x
    if (across * across > direction.x ** 2 + direction.z ** 2) return

    // Turn the ray instead of the building.
    const sin = Math.sin(building.angle)
    const cos = Math.cos(building.angle)
    const x = -dx * cos + dz * sin
    const z = -dx * sin - dz * cos
    const towardX = direction.x * cos - direction.z * sin
    const towardZ = direction.x * sin + direction.z * cos

    // Where the ray enters and leaves the box along each axis
    const x1 = (-building.width / 2 - x) / towardX
    const x2 = (building.width / 2 - x) / towardX
    const y1 = (building.y - origin.y) / direction.y
    const y2 = (building.y + building.height + building.roof - origin.y) / direction.y
    const z1 = (-building.depth / 2 - z) / towardZ
    const z2 = (building.depth / 2 - z) / towardZ
    const enter = Math.max(Math.min(x1, x2), Math.min(y1, y2), Math.min(z1, z2))
    const leave = Math.min(Math.max(x1, x2), Math.max(y1, y2), Math.max(z1, z2))
    if (enter <= leave && enter > 0 && (!hit || enter < hit.distance)) {
      hit = { index, distance: enter }
    }
  })
  return hit
}
