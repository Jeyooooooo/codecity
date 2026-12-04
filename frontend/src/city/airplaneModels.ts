/** Five kinds of airplanes, each one unit long and pointing to +x. */
import type { BufferGeometry } from 'three'
import { airplanes, lights } from '../theme'
import { assemble, box, flat, fromAbove, fromSide, mirrored, round, type Corners, type Part } from './parts'

export interface AirplaneModel {
  model: BufferGeometry
  /** Its outline from above. It's a single shape, so a transparent shadow is equally dark everywhere. */
  shadow: BufferGeometry
}

/** The same plate on both sides */
const pair = (color: string, corners: Corners, bottom: number, thickness: number): Part[] =>
  [corners, mirrored(corners)].map((side) => [color, fromAbove(side, bottom, thickness)])

/** A row of windows along both sides of the body, which light up at night */
const windows = (length: number, width: number, x: number, y: number, height = 0.02): Part => [
  airplanes.glass,
  box([length, height, width], x, y, 0),
  { glow: lights.window },
]

/** Two blades that spin, and the cone in front of them */
const propeller = (x: number, y: number, z: number, span: number): Part[] => [
  [airplanes.metal, box([0.014, span, 0.032], x, y, z), { hub: [y, z] }],
  [airplanes.metal, box([0.05, 0.035, 0.035], x, y, z)],
]

/** Red on the left wing and green on the right one, as on real airplanes */
const wingLights = (x: number, y: number, z: number): Part[] => [
  [lights.left, box([0.045, 0.028, 0.045], x, y, -z), { glow: lights.left }],
  [lights.right, box([0.045, 0.028, 0.045], x, y, z), { glow: lights.right }],
]
const tailLight = (x: number, y: number): Part => [
  lights.tail,
  box([0.035, 0.03, 0.03], x, y, 0),
  { glow: lights.tail },
]

/** From one side of the outline, starting at the nose */
const shadowOf = (half: Corners) => flat([...half, ...mirrored(half)])

/** A large passenger jet */
function airliner(): AirplaneModel {
  const { body, wing, trim } = airplanes.airliner
  const wings: Corners = [[0.14, 0.04], [-0.06, 0.52], [-0.15, 0.52], [-0.1, 0.04]]
  const tail: Corners = [[-0.34, 0.02], [-0.45, 0.2], [-0.52, 0.2], [-0.48, 0.02]]
  const engine: Corners = [[0, 0], [0, 0.022], [0.12, 0.03], [0.13, 0.02], [0.1, 0]]
  return {
    model: assemble([
      [body, round([[-0.52, 0.008], [-0.33, 0.055], [0.33, 0.06], [0.43, 0.04], [0.48, 0]])],
      windows(0.52, 0.117, 0.02, 0.018),
      [airplanes.glass, fromSide([[0.36, 0.02], [0.44, 0.02], [0.39, 0.055], [0.36, 0.055]], 0.06)],
      [trim, fromSide([[-0.28, 0.04], [-0.44, 0.25], [-0.53, 0.25], [-0.47, 0.02]], 0.02)],
      ...pair(wing, wings, -0.03, 0.018),
      ...pair(trim, tail, 0.02, 0.014),
      ...[-0.2, 0.2].map((z): Part => [trim, round(engine).translate(0.02, -0.055, z)]),
      ...wingLights(-0.1, -0.02, 0.52),
      tailLight(-0.5, 0.25),
    ]),
    shadow: shadowOf([
      [0.48, 0.01], [0.34, 0.06], [0.13, 0.06], wings[1], wings[2], [-0.1, 0.06],
      [-0.35, 0.05], tail[1], tail[2], [-0.48, 0.02],
    ]),
  }
}

/** A slim business jet with its engines and stabilizer at the back */
function jet(): AirplaneModel {
  const { body, wing, trim } = airplanes.jet
  const wings: Corners = [[0.04, 0.03], [-0.17, 0.43], [-0.25, 0.43], [-0.2, 0.03]]
  const tail: Corners = [[-0.4, 0], [-0.48, 0.17], [-0.54, 0.17], [-0.53, 0]]
  const engine: Corners = [[0, 0], [0, 0.022], [0.04, 0.034], [0.16, 0.034], [0.15, 0]]
  return {
    model: assemble([
      [body, round([[-0.5, 0.008], [-0.3, 0.05], [0.22, 0.055], [0.38, 0.034], [0.5, 0]])],
      [trim, box([0.5, 0.012, 0.113], 0, -0.012, 0)],
      windows(0.3, 0.111, 0.06, 0.018, 0.024),
      [airplanes.glass, fromSide([[0.25, 0.02], [0.37, 0.02], [0.28, 0.056], [0.25, 0.056]], 0.062)],
      [trim, fromSide([[-0.3, 0.03], [-0.42, 0.22], [-0.52, 0.22], [-0.47, 0.01]], 0.02)],
      ...pair(wing, wings, -0.035, 0.016),
      ...pair(wing, tail, 0.21, 0.014),
      ...[-0.078, 0.078].map((z): Part => [wing, round(engine).translate(-0.36, 0.03, z)]),
      ...wingLights(-0.21, -0.027, 0.43),
      tailLight(-0.53, 0.22),
    ]),
    shadow: shadowOf([
      [0.5, 0.005], [0.3, 0.05], [0.04, 0.055], wings[1], wings[2], [-0.2, 0.06], [-0.2, 0.11],
      [-0.37, 0.11], [-0.4, 0.06], tail[1], tail[2], [-0.53, 0.01],
    ]),
  }
}

/** A heavy freighter with straight wings on its back and four propellers */
function freighter(): AirplaneModel {
  const { body, wing, trim } = airplanes.freighter
  const wings: Corners = [[0.15, 0], [0.1, 0.6], [0.02, 0.6], [-0.03, 0]]
  const tail: Corners = [[-0.38, 0], [-0.42, 0.22], [-0.5, 0.22], [-0.52, 0]]
  const engine: Corners = [[-0.14, 0], [-0.06, 0.028], [0.07, 0.034], [0.09, 0.02], [0.09, 0]]
  return {
    model: assemble([
      [body, round([[-0.36, 0.06], [-0.18, 0.088], [0.28, 0.088], [0.39, 0.06], [0.45, 0]])],
      [body, fromSide([[-0.2, -0.085], [-0.2, 0.085], [-0.52, 0.09], [-0.52, 0.04]], 0.1)], // the ramp
      [trim, round([[-0.15, 0.091], [-0.09, 0.091]])],
      [airplanes.glass, fromSide([[0.3, 0.03], [0.41, 0.03], [0.36, 0.08], [0.3, 0.08]], 0.09), { glow: '#6B5636' }],
      [trim, fromSide([[-0.32, 0.08], [-0.43, 0.32], [-0.53, 0.32], [-0.52, 0.06]], 0.025)],
      ...pair(wing, wings, 0.08, 0.022),
      ...pair(wing, tail, 0.08, 0.018),
      ...[-0.4, -0.21, 0.21, 0.4].flatMap((z): Part[] => [
        [body, round(engine).translate(0.13, 0.08, z)],
        ...propeller(0.235, 0.08, z, 0.17),
      ]),
      ...wingLights(0.06, 0.09, 0.6),
      tailLight(-0.52, 0.32),
    ]),
    shadow: shadowOf([
      [0.45, 0.01], [0.36, 0.08], [0.15, 0.088], wings[1], wings[2], [-0.03, 0.088], [-0.2, 0.088],
      [-0.38, 0.05], tail[1], tail[2], [-0.52, 0.04],
    ]),
  }
}

/** A small open airplane with two pairs of wings */
function biplane(): AirplaneModel {
  const { body, wing, trim } = airplanes.biplane
  const wings: Corners = [[0.26, 0], [0.26, 0.52], [0.2, 0.58], [0.07, 0.58], [0.04, 0.52], [0.04, 0]]
  const tail: Corners = [[-0.33, 0], [-0.39, 0.2], [-0.5, 0.2], [-0.5, 0]]
  return {
    model: assemble([
      [body, round([[-0.5, 0.012], [-0.2, 0.058], [0.2, 0.08], [0.37, 0.08], [0.4, 0.05], [0.4, 0]])],
      [airplanes.glass, box([0.13, 0.03, 0.07], -0.06, 0.065, 0)],
      [trim, round([[-0.03, 0], [-0.02, 0.025], [0.02, 0.025], [0.03, 0]]).translate(-0.06, 0.1, 0)], // the pilot
      [trim, fromSide([[-0.34, 0.02], [-0.4, 0.19], [-0.5, 0.19], [-0.52, 0.02]], 0.02)],
      ...pair(wing, wings, -0.075, 0.02),
      ...pair(wing, wings, 0.17, 0.02),
      ...pair(wing, tail, 0.015, 0.016),
      ...[-0.44, -0.12, 0.12, 0.44].flatMap((z) =>
        [0.08, 0.21].map((x): Part => [airplanes.metal, box([0.016, 0.24, 0.012], x, 0.055, z)]),
      ),
      ...[-0.1, 0.1].flatMap((z): Part[] => [
        [airplanes.metal, box([0.02, 0.1, 0.015], 0.2, -0.12, z * 0.8)],
        [airplanes.metal, box([0.09, 0.09, 0.025], 0.2, -0.18, z)],
      ]),
      ...propeller(0.43, 0, 0, 0.36),
      ...wingLights(0.15, 0.18, 0.58),
      tailLight(-0.5, 0.19),
    ]),
    shadow: shadowOf([
      [0.4, 0.05], [0.26, 0.08], wings[1], wings[2], wings[3], wings[4], [0.04, 0.07], [-0.33, 0.04],
      tail[1], tail[2], [-0.5, 0.01],
    ]),
  }
}

/** An airplane that lands on water, with floats and high wings */
function seaplane(): AirplaneModel {
  const { body, wing, trim } = airplanes.seaplane
  const wings: Corners = [[0.2, 0], [0.18, 0.6], [0.04, 0.6], [0.02, 0]]
  const tail: Corners = [[-0.35, 0], [-0.39, 0.2], [-0.5, 0.2], [-0.5, 0]]
  const float: Corners = [[-0.24, -0.16], [0.36, -0.16], [0.3, -0.22], [0.02, -0.225], [-0.24, -0.185]]
  return {
    model: assemble([
      [body, round([[-0.5, 0.014], [-0.14, 0.066], [0.16, 0.08], [0.34, 0.066], [0.39, 0.03], [0.39, 0]])],
      [body, fromSide([[-0.16, 0.04], [0.22, 0.04], [0.15, 0.115], [-0.08, 0.115]], 0.12)], // the cabin
      [airplanes.glass, box([0.2, 0.045, 0.126], 0.03, 0.08, 0), { glow: lights.window }],
      [trim, box([0.46, 0.016, 0.165], 0.06, -0.005, 0)],
      [trim, fromSide([[-0.3, 0.03], [-0.41, 0.22], [-0.5, 0.22], [-0.51, 0.02]], 0.022)],
      ...pair(wing, wings, 0.115, 0.022),
      ...pair(wing, tail, 0.02, 0.016),
      ...pair(trim, [[0.181, 0.5], [0.178, 0.6], [0.04, 0.6], [0.038, 0.5]], 0.113, 0.027),
      ...[-0.14, 0.14].flatMap((z): Part[] => [
        [trim, fromSide(float, 0.075).translate(0, 0, z)],
        [airplanes.metal, box([0.018, 0.16, 0.014], 0.17, -0.1, z * 0.8)],
        [airplanes.metal, box([0.018, 0.16, 0.014], -0.07, -0.1, z * 0.8)],
        [airplanes.metal, box([0.02, 0.2, 0.014], 0.1, 0.03, z * 1.5)],
      ]),
      ...propeller(0.415, 0, 0, 0.32),
      ...wingLights(0.11, 0.14, 0.6),
      tailLight(-0.5, 0.22),
    ]),
    shadow: shadowOf([
      [0.39, 0.03], [0.36, 0.17], [0.19, 0.18], wings[1], wings[2], [0.03, 0.18], [-0.24, 0.17], [-0.24, 0.06],
      [-0.35, 0.04], tail[1], tail[2], [-0.5, 0.01],
    ]),
  }
}

export const AIRPLANE_MODELS = {
  airliner: airliner(),
  jet: jet(),
  freighter: freighter(),
  biplane: biplane(),
  seaplane: seaplane(),
}
