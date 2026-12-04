import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { BufferGeometry, Color, Float32BufferAttribute, MeshBasicMaterial, type IUniform } from 'three'
import { colors, lights } from '../theme'
import { daylight } from './daylight'
import { districtOutline } from './Land'
import type { CityLayout } from './layout'

const WIDTHS_PX = [4, 2.75, 2] // for folders at the top level, one level down, and all deeper ones
const MIN_WIDTH = 0.05 // close up, the line grows with the land
const MAX_SHARE = 0.08 // of the radius, so that a line never fills a small neighborhood
const LIFT = 0.012 // above the grass
const DAY_COLOR = new Color(colors.sign)
const NIGHT_COLOR = new Color(lights.street)

/**
 * A line along the edge of every neighborhood. It keeps its width on the screen, so the borders
 * stay visible when a large city is seen from far away.
 */
export function Borders({ layout }: { layout: CityLayout }) {
  const screenHeight = useThree((state) => state.size.height)
  const invalidate = useThree((state) => state.invalidate)
  const height = useRef<IUniform<number>>({ value: screenHeight }).current
  const geometry = useMemo(() => createBorders(layout), [layout])
  const material = useMemo(() => createBorderMaterial(height), [height])

  useEffect(() => () => geometry.dispose(), [geometry])
  useEffect(() => () => material.dispose(), [material])
  useLayoutEffect(() => {
    height.value = screenHeight
    invalidate()
  }, [height, screenHeight, invalidate])

  // Green isn't visible in the dark, so the street lights go on. They don't fade in, because the colors
  // in between look like the grass.
  useFrame(() => material.color.copy(daylight.night.value < 0.5 ? DAY_COLOR : NIGHT_COLOR))

  return <mesh geometry={geometry} material={material} raycast={() => undefined} />
}

/** All lines in one geometry. The shader moves the inner side of each line to set its width. */
function createBorders({ districts }: CityLayout): BufferGeometry {
  const positions: number[] = []
  const inward: number[] = [] // zero on the outer side, which stays on the edge
  const widths: number[] = [] // in pixels, and the most it may be in the scene
  for (const district of districts.slice(1)) {
    const edge = districtOutline(district)
    const width = WIDTHS_PX[Math.min(district.depth, WIDTHS_PX.length) - 1]
    const add = ([x, z]: [number, number], isInner: boolean) => {
      const length = Math.hypot(x, z)
      positions.push(district.x + x, district.y + LIFT, district.z + z)
      inward.push(isInner ? -x / length : 0, isInner ? -z / length : 0)
      widths.push(width, district.radius * MAX_SHARE)
    }
    edge.forEach((from, i) => {
      const to = edge[(i + 1) % edge.length]
      add(from, false)
      add(to, false)
      add(to, true)
      add(from, false)
      add(to, true)
      add(from, true)
    })
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('inward', new Float32BufferAttribute(inward, 2))
  geometry.setAttribute('lineWidth', new Float32BufferAttribute(widths, 2))
  return geometry
}

function createBorderMaterial(height: IUniform<number>) {
  const material = new MeshBasicMaterial({ color: colors.sign, side: 2 })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.screenHeight = height
    shader.vertexShader =
      'uniform float screenHeight;\nattribute vec2 inward;\nattribute vec2 lineWidth;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float distanceToCamera = -(modelViewMatrix * vec4(position, 1.0)).z;
        float pixel = 2.0 * distanceToCamera / (projectionMatrix[1][1] * screenHeight);
        transformed.xz += inward * min(max(lineWidth.x * pixel, ${MIN_WIDTH}), lineWidth.y);`,
      )
  }
  return material
}
