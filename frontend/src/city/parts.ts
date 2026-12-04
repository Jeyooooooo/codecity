/** Helps to build small models, such as trains and airplanes, out of simple painted parts. */
import {
  BufferGeometry,
  Color,
  ExtrudeGeometry,
  Float32BufferAttribute,
  MathUtils,
  Shape,
  ShapeGeometry,
  Vector2,
  type Camera,
  type Vector3,
} from 'three'

export type Corners = [number, number][]
export type Part = [color: string, geometry: BufferGeometry]

/** All parts in one geometry with a color at each corner, so that a model is a single draw call. */
export function assemble(parts: Part[]): BufferGeometry {
  const model = new BufferGeometry()
  const pieces = parts.map(([, geometry]) => (geometry.index ? geometry.toNonIndexed() : geometry))
  for (const name of ['position', 'normal']) {
    const values = pieces.flatMap((piece) => [...piece.attributes[name].array])
    model.setAttribute(name, new Float32BufferAttribute(values, 3))
  }
  const paint = pieces.flatMap((piece, i) => {
    const color = new Color(parts[i][0]).toArray()
    return Array.from({ length: piece.attributes.position.count }, () => color).flat()
  })
  model.setAttribute('color', new Float32BufferAttribute(paint, 3))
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

/** The same without any thickness. */
export const flat = (corners: Corners) => new ShapeGeometry(toShape(corners)).rotateX(Math.PI / 2)

/** The same shape on the other side of the model. */
export const mirrored = (corners: Corners) => corners.map(([x, z]): [number, number] => [x, -z]).reverse()

/** Things that fly right in front of the viewer would hide the city, so they disappear. */
export function visibleSize(size: number, position: Vector3, camera: Camera): number {
  const distance = camera.position.distanceTo(position)
  return Math.max(1e-4, size * MathUtils.smoothstep(distance, size * 5, size * 10))
}
