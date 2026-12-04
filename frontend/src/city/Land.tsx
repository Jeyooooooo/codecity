import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  Float32BufferAttribute,
  IcosahedronGeometry,
  InstancedMesh,
  MathUtils,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
  type IUniform,
} from 'three'
import { land } from '../theme'
import { COLOR_BLEND_S, MAX_FRAME_S } from './Buildings'
import { coastAngle, coastDistance } from './coast'
import { TERRACE_HEIGHT, type CityLayout, type District } from './layout'
import type { Railway } from './railway'
import { createRandom, hashText } from './random'

interface LandProps {
  layout: CityLayout
  /** Turn the land pale, so that it doesn't compete with the colors of a metric. */
  quiet: boolean
  reducedMotion: boolean
}

/** The island: its beach, a terrace for each folder, the railway, and trees where there's space left. */
export function Land({ layout, quiet, reducedMotion }: LandProps) {
  const invalidate = useThree((state) => state.invalidate)
  const quietness = useRef<IUniform<number>>({ value: quiet ? 1 : 0 }).current
  const ground = useMemo(() => createGround(layout), [layout])
  const trees = useMemo(() => createTrees(layout, quietness), [layout, quietness])
  const material = useMemo(() => createLandMaterial(quietness), [quietness])

  useEffect(() => () => ground.dispose(), [ground])
  useEffect(
    () => () => {
      ;(trees.material as MeshStandardMaterial).dispose()
      trees.dispose()
    },
    [trees],
  )
  useLayoutEffect(() => invalidate(), [quiet, invalidate])

  useFrame((_, frameTime) => {
    const goal = quiet ? 1 : 0
    if (quietness.value === goal) return
    const step = reducedMotion ? 1 : Math.min(frameTime, MAX_FRAME_S) / COLOR_BLEND_S
    quietness.value = MathUtils.clamp(quietness.value + (goal ? step : -step), 0, 1)
    invalidate()
  })

  return (
    <>
      <mesh geometry={ground} material={material} receiveShadow />
      <primitive object={trees} dispose={null} />
    </>
  )
}

/** Fades the vertex colors toward one pale tone. */
function createLandMaterial(quietness: IUniform<number>, flatShading = false) {
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.quietness = quietness
    shader.uniforms.quietColor = { value: new Color(land.quiet) }
    shader.fragmentShader =
      'uniform float quietness;\nuniform vec3 quietColor;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        diffuseColor.rgb = mix(diffuseColor.rgb, quietColor * (0.82 + 0.25 * diffuseColor.g), quietness * 0.88);`,
      )
  }
  return material
}

/** The outline of a round piece of land, slightly uneven so that it doesn't look machined. */
function wavyRadius(radius: number, seed: number, wave: number) {
  const random = createRandom(seed)
  const waves = [2, 3, 5].map((count) => ({ count, shift: random() * 7, size: random() / count }))
  return (angle: number) =>
    radius +
    wave * waves.reduce((sum, { count, shift, size }) => sum + size * Math.sin(angle * count + shift), 0)
}

function outline(radius: number, seed: number, wave: number): [x: number, z: number][] {
  const sides = Math.round(MathUtils.clamp(radius * 10, 28, 160))
  const radiusAt = wavyRadius(radius, seed, wave)
  return Array.from({ length: sides }, (_, i) => {
    const angle = (i / sides) * Math.PI * 2
    return [Math.sin(angle) * radiusAt(angle), Math.cos(angle) * radiusAt(angle)]
  })
}

/** The edge of a neighborhood, around its own middle. */
export const districtOutline = ({ radius, path }: District) => outline(radius, hashText(path), 0.1)

/** A line around the island, scaled and then moved outward from the coast. */
export const shoreline = ({ coast }: CityLayout, scale: number, outward: number): [x: number, z: number][] =>
  coast.map((distance, i) => {
    const angle = coastAngle(i)
    const radius = distance * scale + outward * (1 + 0.35 * Math.sin(angle * 3 + 1))
    return [Math.sin(angle) * radius, Math.cos(angle) * radius]
  })

/** All terraces and tracks in one geometry, so the land is a single draw call. */
function createGround(layout: CityLayout): BufferGeometry {
  const { districts } = layout
  const positions: number[] = []
  const normals: number[] = []
  const vertexColors: number[] = []
  const add = (color: Color, normal: number[], ...points: number[][]) => {
    for (const point of points) {
      positions.push(...point)
      normals.push(...normal)
      vertexColors.push(color.r, color.g, color.b)
    }
  }
  const terrace = (
    { x, z }: { x: number; z: number },
    edge: [number, number][],
    from: number,
    to: number,
    top: Color,
    side: Color,
    isFlatLooking = false, // lights the sides like the top, for edges too thin to draw well
  ) => {
    edge.forEach(([x1, z1], i) => {
      const [x2, z2] = edge[(i + 1) % edge.length]
      const length = Math.hypot(x1 + x2, z1 + z2)
      const outward = isFlatLooking ? [0, 1, 0] : [(x1 + x2) / length, 0, (z1 + z2) / length]
      const a = [x + x1, z + z1]
      const b = [x + x2, z + z2]
      add(top, [0, 1, 0], [x, to, z], [a[0], to, a[1]], [b[0], to, b[1]])
      add(side, outward, [a[0], from, a[1]], [b[0], from, b[1]], [b[0], to, b[1]])
      add(side, outward, [a[0], from, a[1]], [b[0], to, b[1]], [a[0], to, a[1]])
    })
  }

  const sand = new Color(land.sand)
  const earth = new Color(land.earth)
  const grass = land.grass.map((color) => new Color(color))
  const middle = { x: 0, z: 0 }
  terrace(middle, shoreline(layout, 1.012, 0.8), -0.1, TERRACE_HEIGHT * 0.45, sand, sand, true)
  terrace(middle, shoreline(layout, 1, 0), 0, TERRACE_HEIGHT, grass[0], earth, true)
  for (const district of districts.slice(1)) {
    const edge = districtOutline(district)
    // Below the first levels, the two lightest tones alternate.
    const tone = district.depth < grass.length ? district.depth : 2 + (district.depth % 2)
    terrace(district, edge, district.y - TERRACE_HEIGHT, district.y, grass[tone], earth)
  }
  drawTracks(layout.railway, (color, a, b, c, d) => {
    add(color, [0, 1, 0], a, c, b, b, c, d)
  })

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(vertexColors, 3))
  return geometry
}

// Relative to the width of the track
const SLEEPER_SPACING = 0.62
const SLEEPER_LENGTH = 0.2
const RAILS = [-0.27, 0.27]
const RAIL_WIDTH = 0.07
const LIFT = 0.016 // above the lines around neighborhoods, in world units

type Corner = [x: number, y: number, z: number]

/** Gravel, then sleepers, then rails. All of them are flat, each a little higher than the last. */
function drawTracks(
  { tracks, width }: Railway,
  addStrip: (color: Color, a: Corner, b: Corner, c: Corner, d: Corner) => void,
) {
  const gravel = new Color(land.gravel)
  const sleepers = new Color(land.sleepers)
  const rails = new Color(land.rails)
  for (const track of tracks) {
    const last = track.length - 1
    const sides = track.map((_, i) => {
      const [x1, , z1] = track[Math.max(0, i - 1)]
      const [x2, , z2] = track[Math.min(last, i + 1)]
      const length = Math.hypot(x2 - x1, z2 - z1)
      return [((z2 - z1) / length) * width, ((x1 - x2) / length) * width]
    })
    const at = (i: number, aside: number, lift: number, ahead = 0): Corner => [
      track[i][0] + sides[i][0] * aside - sides[i][1] * ahead,
      track[i][1] + LIFT + lift * width,
      track[i][2] + sides[i][1] * aside + sides[i][0] * ahead,
    ]
    const addPart = (i: number, color: Color, from: number, to: number, lift: number) =>
      addStrip(color, at(i, from, lift), at(i, to, lift), at(i + 1, from, lift), at(i + 1, to, lift))

    let untilSleeper = 0
    for (let i = 0; i < last; i++) {
      addPart(i, gravel, -0.5, 0.5, 0.015)
      for (const rail of RAILS) addPart(i, rails, rail - RAIL_WIDTH / 2, rail + RAIL_WIDTH / 2, 0.05)
      untilSleeper -= Math.hypot(track[i + 1][0] - track[i][0], track[i + 1][2] - track[i][2]) / width
      if (untilSleeper > 0) continue
      untilSleeper += SLEEPER_SPACING
      const [near, far] = [0, SLEEPER_LENGTH].map((ahead) =>
        [-0.42, 0.42].map((aside) => at(i, aside, 0.032, ahead)),
      )
      addStrip(sleepers, near[0], near[1], far[0], far[1])
    }
  }
}

/** A trunk with a round crown, in one geometry. The instance color tints both. */
const treeGeometry = (() => {
  const trunk = new CylinderGeometry(0.03, 0.04, 0.2, 5).translate(0, 0.1, 0).toNonIndexed()
  const crown = new IcosahedronGeometry(0.2, 0).scale(1, 1.15, 1).translate(0, 0.36, 0)
  const geometry = new BufferGeometry()
  for (const name of ['position', 'normal']) {
    const values = [trunk, crown].flatMap((part) => [...part.attributes[name].array])
    geometry.setAttribute(name, new Float32BufferAttribute(values, 3))
  }
  const brown = new Color(land.trunk)
  const trunkCount = trunk.attributes.position.count
  const tints = Array.from({ length: geometry.attributes.position.count }, (_, i) =>
    i < trunkCount ? brown.toArray() : [1, 1, 1],
  )
  geometry.setAttribute('color', new Float32BufferAttribute(tints.flat(), 3))
  return geometry
})()

const MAX_TREES = 3500
const TREES_PER_AREA = 0.32
const TREE_SPACE = 0.2
const BORDER_SPACE = 0.75 // keeps treetops from covering the lines around neighborhoods

/** Tells whether a tree would stand on a track. A grid keeps this fast for thousands of trees. */
function trackFinder({ tracks, width }: Railway) {
  const space = width * 0.5 + 0.4
  const cells = new Map<string, [x: number, z: number][]>()
  const cellOf = (value: number) => Math.floor(value / space)
  for (const [x, , z] of tracks.flat()) {
    const key = `${cellOf(x)},${cellOf(z)}`
    const cell = cells.get(key)
    if (cell) cell.push([x, z])
    else cells.set(key, [[x, z]])
  }
  const around = [-1, 0, 1].flatMap((dx) => [-1, 0, 1].map((dz) => [dx, dz]))
  return (x: number, z: number) =>
    around.some(([dx, dz]) =>
      cells
        .get(`${cellOf(x) + dx},${cellOf(z) + dz}`)
        ?.some((point) => Math.hypot(point[0] - x, point[1] - z) < space),
    )
}

/** Plant trees at random places that no building or folder uses. */
function createTrees(layout: CityLayout, quietness: IUniform<number>): InstancedMesh {
  const { districts, coast, railway } = layout
  const isOnTrack = trackFinder(railway)
  const spots: { x: number; y: number; z: number; size: number; color: string }[] = []
  const islandArea = coast.reduce((sum, radius) => sum + radius ** 2, 0) / coast.length
  const wanted = districts.map(({ radius, plots, depth }) => {
    const used = plots.reduce((sum, plot) => sum + plot.radius ** 2, 0)
    const area = depth === 0 ? islandArea : radius ** 2
    return Math.PI * Math.max(0, area - used) * TREES_PER_AREA
  })
  const share = Math.min(1, MAX_TREES / wanted.reduce((sum, count) => sum + count, 0))

  districts.forEach((district, i) => {
    const random = createRandom(hashText(district.path) + 1)
    let left = Math.round(wanted[i] * share)
    const edgeSpace = district.depth === 0 ? 0.3 : Math.min(BORDER_SPACE, district.radius * 0.25)
    for (let attempt = left * 6; attempt > 0 && left > 0; attempt--) {
      const angle = random() * Math.PI * 2
      const reach = district.depth === 0 ? coastDistance(coast, angle) : district.radius
      const distance = Math.sqrt(random()) * (reach - edgeSpace)
      const from = district.depth === 0 ? { x: 0, z: 0 } : district
      const x = from.x + Math.sin(angle) * distance
      const z = from.z + Math.cos(angle) * distance
      const isFree = district.plots.every(
        (plot) =>
          Math.hypot(plot.x - x, plot.z - z) >
          (plot.isFolder ? plot.radius + BORDER_SPACE : 0.6 + TREE_SPACE),
      )
      if (!isFree) continue
      if (isOnTrack(x, z)) continue
      const color = land.trees[Math.floor(random() * land.trees.length)]
      spots.push({ x, y: district.y, z, size: 0.65 + random() * 0.6, color })
      left--
    }
  })

  const mesh = new InstancedMesh(treeGeometry, createLandMaterial(quietness, true), spots.length)
  const matrix = new Matrix4()
  const turn = new Quaternion()
  const up = new Vector3(0, 1, 0)
  const color = new Color()
  spots.forEach(({ x, y, z, size, color: green }, i) => {
    turn.setFromAxisAngle(up, i)
    matrix.compose(new Vector3(x, y, z), turn, new Vector3(size, size * (0.9 + (i % 5) * 0.1), size))
    mesh.setMatrixAt(i, matrix)
    mesh.setColorAt(i, color.set(green))
  })
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  mesh.raycast = () => undefined
  return mesh
}
