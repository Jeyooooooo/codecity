/** Helps to build small models, such as boats, airplanes, and birds, out of simple painted parts. */
import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ExtrudeGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  MathUtils,
  Shape,
  ShapeGeometry,
  Vector2,
  type Camera,
  type Vector3,
} from 'three'

export type Corners = [number, number][]
export type Part = [color: string, geometry: BufferGeometry, extras?: Extras]
interface Extras {
  /** The light that it gives off at night */
  glow?: string
  /** The height and side of the axis that it spins around */
  hub?: [y: number, z: number]
}

/** All parts in one geometry with a color at each corner, so that a model is a single draw call. */
export function assemble(parts: Part[]): BufferGeometry {
  const model = new BufferGeometry()
  const pieces = parts.map(([, geometry]) => (geometry.index ? geometry.toNonIndexed() : geometry))
  for (const name of ['position', 'normal']) {
    const values = pieces.flatMap((piece) => [...piece.attributes[name].array])
    model.setAttribute(name, new Float32BufferAttribute(values, 3))
  }
  const setForEachPart = (name: string, valueOf: (part: Part) => number[]) => {
    const values = pieces.flatMap((piece, i) => {
      const value = valueOf(parts[i])
      return Array.from({ length: piece.attributes.position.count }, () => value).flat()
    })
    model.setAttribute(name, new Float32BufferAttribute(values, 3))
  }
  setForEachPart('color', ([color]) => new Color(color).toArray())
  setForEachPart('glow', ([, , extras]) => new Color(extras?.glow ?? '#000000').toArray())
  setForEachPart('hub', ([, , extras]) => (extras?.hub ? [...extras.hub, 1] : [0, 0, 0]))
  return model
}

const toShape = (corners: Corners) => new Shape(corners.map(([x, y]) => new Vector2(x, y)))

/** A block from its side view: x is along the model, and y is up. */
export const fromSide = (corners: Corners, width: number) =>
  new ExtrudeGeometry(toShape(corners), { depth: width, bevelEnabled: false }).translate(0, 0, -width / 2)

/** A plate from its view from above: x is along the model, and z is to the side. */
export const fromAbove = (corners: Corners, bottom: number, thickness: number) =>
  new ExtrudeGeometry(toShape(corners), { depth: thickness, bevelEnabled: false })
    .rotateX(Math.PI / 2)
    .translate(0, bottom + thickness, 0)

/** A round body from its radius at each place along the model, from the back to the front. */
export const round = (profile: Corners) =>
  new LatheGeometry(
    profile.map(([x, radius]) => new Vector2(radius, x)),
    12,
  ).rotateZ(-Math.PI / 2)

export const box = (size: [number, number, number], x: number, y: number, z: number) =>
  new BoxGeometry(...size).translate(x, y, z)

/** Triangles from their corners, three by three */
export function triangles(...corners: [number, number, number][]): BufferGeometry {
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(corners.flat(), 3))
  geometry.computeVertexNormals()
  return geometry
}

/** The same without any thickness. */
export const flat = (corners: Corners) => new ShapeGeometry(toShape(corners)).rotateX(Math.PI / 2)

/** The same shape on the other side of the model. */
export const mirrored = (corners: Corners) => corners.map(([x, z]): [number, number] => [x, -z]).reverse()

/** Things that fly right in front of the viewer would hide the city, so they disappear. */
export function visibleSize(size: number, position: Vector3, camera: Camera): number {
  const distance = camera.position.distanceTo(position)
  return Math.max(1e-4, size * MathUtils.smoothstep(distance, size * 5, size * 10))
}
