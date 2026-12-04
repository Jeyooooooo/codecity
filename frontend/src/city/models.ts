/** The shape of each kind of building, and the material that paints walls, windows, and roofs. */
import {
  BufferGeometry,
  Color,
  EdgesGeometry,
  Float32BufferAttribute,
  MeshDepthMaterial,
  MeshStandardMaterial,
  Vector3,
  type IUniform,
} from 'three'
import { lights } from '../theme'
import { daylight } from './daylight'
import { KINDS, type Kind } from './kinds'
import { FLOOR_HEIGHT, ROOF_HEIGHTS, type Building } from './layout'

/**
 * A corner of a model. x and z go from -0.5 to 0.5 and are scaled to the footprint. `rise` is
 * a height above the top of the walls in world units, so roofs keep their shape on tall buildings.
 * Without it, the corner is on the ground.
 */
type Corner = [x: number, z: number, rise?: number]

const WALL = 0
const ROOF = 1
const ROOF_WINDOW = 2

class Model {
  private positions: number[] = []
  private rises: number[] = []
  private parts: number[] = []

  /** A flat polygon with its corners counterclockwise, seen from outside. */
  face(part: number, ...corners: Corner[]) {
    for (let i = 1; i < corners.length - 1; i++) {
      for (const [x, z, rise] of [corners[0], corners[i], corners[i + 1]]) {
        this.positions.push(x, rise === undefined ? 0 : 1, z)
        this.rises.push(rise ?? 0)
        this.parts.push(part)
      }
    }
  }

  /** Vertical walls along a closed outline, counterclockwise from above. */
  walls(part: number, outline: [number, number][], from: number | undefined, to: number) {
    outline.forEach(([x1, z1], i) => {
      const [x2, z2] = outline[(i + 1) % outline.length]
      this.face(part, [x1, z1, from], [x2, z2, from], [x2, z2, to], [x1, z1, to])
    })
  }

  block(part: number, width: number, depth: number, from: number | undefined, to: number, x = 0, z = 0) {
    const outline = rectangle(width, depth, x, z)
    this.walls(part, outline, from, to)
    this.face(ROOF, ...outline.map(([px, pz]): Corner => [px, pz, to]))
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('rise', new Float32BufferAttribute(this.rises, 1))
    geometry.setAttribute('part', new Float32BufferAttribute(this.parts, 1))
    // Slopes depend on the footprint, which is close to 0.85 for all kinds.
    const shape = geometry.clone()
    const position = shape.attributes.position
    for (let i = 0; i < position.count; i++) {
      position.setXYZ(i, position.getX(i) * 0.85, position.getY(i) + this.rises[i], position.getZ(i) * 0.85)
    }
    shape.computeVertexNormals()
    geometry.setAttribute('normal', shape.attributes.normal)
    return geometry
  }
}

const rectangle = (width: number, depth: number, x = 0, z = 0): [number, number][] => [
  [x - width / 2, z + depth / 2],
  [x + width / 2, z + depth / 2],
  [x + width / 2, z - depth / 2],
  [x - width / 2, z - depth / 2],
]

/** A tower with a smaller top floor and a machine room. */
function tower() {
  const model = new Model()
  const top = ROOF_HEIGHTS.code
  model.block(WALL, 1, 1, undefined, 0)
  model.block(ROOF, 0.72, 0.72, 0, top * 0.6)
  model.block(ROOF, 0.3, 0.26, top * 0.6, top, 0.12, -0.1)
  return model.build()
}

/** A workshop with a saw-tooth roof, whose steep sides are windows. */
function workshop() {
  const model = new Model()
  const top = ROOF_HEIGHTS.tests
  model.walls(WALL, rectangle(1, 1), undefined, 0)
  const teeth = 3
  for (let i = 0; i < teeth; i++) {
    const left = -0.5 + i / teeth
    const right = left + 1 / teeth
    model.face(ROOF_WINDOW, [left, -0.5, 0], [left, 0.5, 0], [left, 0.5, top], [left, -0.5, top])
    model.face(ROOF, [left, 0.5, top], [right, 0.5, 0], [right, -0.5, 0], [left, -0.5, top])
    model.face(WALL, [left, 0.5, 0], [right, 0.5, 0], [left, 0.5, top])
    model.face(WALL, [left, -0.5, 0], [left, -0.5, top], [right, -0.5, 0])
  }
  return model.build()
}

/** A house with a pitched roof that overhangs the walls, and a chimney. */
function house() {
  const model = new Model()
  const top = ROOF_HEIGHTS.docs
  const [x, z, drop] = [0.56, 0.6, -0.05]
  model.walls(WALL, rectangle(1, 1), undefined, 0)
  model.face(ROOF, [-x, z, drop], [x, z, drop], [x, 0, top], [-x, 0, top])
  model.face(ROOF, [x, -z, drop], [-x, -z, drop], [-x, 0, top], [x, 0, top])
  model.face(WALL, [x, z, drop], [x, -z, drop], [x, 0, top])
  model.face(WALL, [-x, -z, drop], [-x, z, drop], [-x, 0, top])
  model.face(ROOF, [-x, z, drop], [-x, -z, drop], [x, -z, drop], [x, z, drop]) // underside
  model.block(WALL, 0.12, 0.14, 0, top * 0.95, 0.26, -0.22)
  return model.build()
}

/** A round tank with a low cone on top. */
function tank() {
  const model = new Model()
  const sides = 20
  const ring = (radius: number) =>
    Array.from({ length: sides }, (_, i): [number, number] => {
      const angle = (i / sides) * Math.PI * 2
      return [Math.sin(angle) * radius, Math.cos(angle) * radius]
    })
  const outer = ring(0.5)
  model.walls(WALL, outer, undefined, 0)
  outer.forEach((corner, i) => {
    model.face(ROOF, [...corner, 0], [...outer[(i + 1) % sides], 0], [0, 0, ROOF_HEIGHTS.data * 0.8])
  })
  model.block(ROOF, 0.16, 0.16, 0.04, ROOF_HEIGHTS.data)
  return model.build()
}

export const MODELS: Record<Kind, BufferGeometry> = {
  code: tower(),
  tests: workshop(),
  docs: house(),
  data: tank(),
}

const vertexStart = /* glsl */ `
  attribute float rise;
`
// Instances have different heights, so a height in world units is divided by the one of the instance.
const vertexMove = /* glsl */ `
  #include <begin_vertex>
  transformed.y += rise / length(instanceMatrix[1].xyz);
`

/** For shadows. Three.js uses its own material for them, which doesn't know about roofs. */
export const depthMaterial = new MeshDepthMaterial()
depthMaterial.onBeforeCompile = (shader) => {
  shader.vertexShader = (vertexStart + shader.vertexShader).replace('#include <begin_vertex>', vertexMove)
}

const PATTERNS: Record<Kind, string> = {
  // Three window styles for towers: single windows, long bands, and tall strips
  code: 'vStyle < 0.4 ? vec2(0.30, 0.30) : vStyle < 0.72 ? vec2(0.47, 0.26) : vec2(0.27, 0.46)',
  tests: 'vec2(0.34, 0.28)',
  docs: 'vec2(0.22, 0.26)',
  data: 'vec2(0.5, 0.05)', // seams between steel plates, one per floor
}
const WINDOW_WIDTH: Record<Kind, string> = { code: '0.17', tests: '0.26', docs: '0.29', data: '9.0' }

const GLOW: Record<Kind, string> = { code: '0.9', tests: '0.85', docs: '0.95', data: '0.3' }

/**
 * Each instance has a `paint`: its wall color, and whether it's shown in its own materials (1) or
 * in a single data color (0). Windows are drawn by the shader, with one row per floor. In the evening,
 * the lights go on in one window after another.
 */
export function createBuildingMaterial(kind: Kind): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ roughness: 0.95, metalness: 0 })
  const glass: IUniform<Color> = { value: new Color(KINDS[kind].glass) }
  const lamp: IUniform<Color> = { value: new Color(lights.window) }
  material.onBeforeCompile = (shader) => {
    shader.uniforms.glass = glass
    shader.uniforms.lamp = lamp
    shader.uniforms.night = daylight.night
    shader.uniforms.litWindows = daylight.litWindows
    shader.vertexShader = (
      vertexStart +
      /* glsl */ `
      attribute float part;
      attribute vec4 paint;
      attribute vec4 roofPaint;
      varying vec4 vPaint;
      varying vec3 vRoof;
      varying float vStyle;
      varying float vPart;
      varying vec3 vWall; // along the wall, height, width of the wall
      varying float vWallTop;
      varying float vHouse; // a number for this side of this building
      ` +
      shader.vertexShader
    )
      .replace(
        '#include <beginnormal_vertex>',
        /* glsl */ `
        vec3 boxSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vec3 objectNormal = normal * boxSize; // undone later, because these are already world normals
        `,
      )
      .replace(
        '#include <begin_vertex>',
        vertexMove +
          /* glsl */ `
        bool facesX = abs(normal.x) > abs(normal.z);
        vWall = vec3(
          facesX ? position.z * boxSize.z : position.x * boxSize.x,
          position.y * boxSize.y + rise,
          facesX ? boxSize.z : boxSize.x
        );
        vWallTop = boxSize.y;
        vPart = part;
        vPaint = paint;
        vRoof = roofPaint.rgb;
        vStyle = roofPaint.a;
        vHouse = fract(roofPaint.a * 7.31 + (facesX ? 0.37 : 0.0)) * 40.0;
        `,
      )
    shader.fragmentShader = (
      /* glsl */ `
      uniform vec3 glass;
      uniform vec3 lamp;
      uniform float night;
      uniform float litWindows;
      varying vec4 vPaint;
      varying vec3 vRoof;
      varying float vStyle;
      varying float vPart;
      varying vec3 vWall;
      varying float vWallTop;
      varying float vHouse;

      // How much of this pixel is window, from 0 to 1, and how much is a window with a light on.
      // Far away, both become an even average.
      vec2 windowShare() {
        float columns = max(1.0, floor(vWall.z / ${WINDOW_WIDTH[kind]}));
        vec2 cell = vec2((vWall.x / vWall.z + 0.5) * columns, vWall.y / ${FLOOR_HEIGHT.toFixed(2)});
        vec2 blur = fwidth(cell) + 0.0001;
        vec2 size = ${PATTERNS[kind]};
        vec2 inside = size - abs(fract(cell) - 0.5);
        vec2 share = smoothstep(-blur, blur, inside);
        float sharp = share.x * share.y;
        float average = min(1.0, size.x * 2.0) * size.y * 2.0;
        float distant = smoothstep(0.3, 0.8, max(blur.x, blur.y));
        float someone = fract(sin(dot(vec3(floor(cell), vHouse), vec3(12.99, 78.23, 37.72))) * 43758.5);
        float isLit = step(someone, litWindows * 0.7);
        vec2 windows = mix(sharp * vec2(1.0, isLit), average * vec2(1.0, litWindows * 0.7), distant);
        float fullFloor = step((floor(cell.y) + 1.0) * ${FLOOR_HEIGHT.toFixed(2)}, vWallTop + 0.02);
        return windows * fullFloor * step(0.0, vWall.y);
      }
      ` + shader.fragmentShader
    ).replace(
      '#include <color_fragment>',
      /* glsl */ `
      #include <color_fragment>
      vec3 wall = vPaint.rgb;
      vec3 window = mix(wall * 0.62, glass, vPaint.a);
      vec3 surface = wall;
      float lit = 0.0;
      if (vPart < 0.5) {
        vec2 windows = windowShare();
        surface = mix(wall, window, windows.x);
        lit = windows.y;
      }
      else if (vPart < 1.5) surface = mix(wall, vRoof, vPaint.a);
      else {
        surface = window;
        lit = litWindows * 0.8;
      }
      diffuseColor.rgb = surface;
      `,
    ).replace(
      '#include <opaque_fragment>',
      // A building that stands out in a single color, such as the selected one, shines in that color.
      /* glsl */ `
      outgoingLight = mix(outgoingLight, lamp, lit * vPaint.a * ${GLOW[kind]});
      outgoingLight += vPaint.rgb * (1.0 - vPaint.a) * night * 0.6;
      #include <opaque_fragment>
      `,
    )
  }
  material.customProgramCacheKey = () => `building-${kind}`
  return material
}

/** The edges of one building at its real size, as pairs of points. */
export function buildingEdges({ kind, width, height, depth }: Building): Vector3[] {
  const geometry = new BufferGeometry()
  const { position, rise } = MODELS[kind].attributes
  const points: number[] = []
  for (let i = 0; i < position.count; i++) {
    points.push(
      position.getX(i) * width,
      position.getY(i) * height + rise.getX(i),
      position.getZ(i) * depth,
    )
  }
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3))
  const edges = new EdgesGeometry(geometry, 30).attributes.position
  return Array.from({ length: edges.count }, (_, i) => new Vector3().fromBufferAttribute(edges, i))
}
