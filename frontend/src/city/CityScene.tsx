import { ContactShadows, Grid } from '@react-three/drei'
import { Canvas, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Color, type DirectionalLight } from 'three'
import { colors } from '../theme'
import { useReducedMotion } from '../useMediaQuery'
import { Buildings } from './Buildings'
import {
  CameraControls,
  FIELD_OF_VIEW,
  NO_INSETS,
  useStartDistance,
  type Insets,
} from './CameraControls'
import type { Layer } from './colorModes'
import { DistrictLabels } from './DistrictLabels'
import { Districts } from './Districts'
import { HoverLabel } from './HoverLabel'
import type { Building, CityLayout } from './layout'
import { SurveyPin } from './SurveyPin'

interface CitySceneProps {
  layout: CityLayout
  layer: Layer
  /** Written on the front edge of the city's base. */
  name: string
  showLanguage?: boolean
  selected?: number | null // index into layout.buildings
  /** Without this, buildings can't be selected. */
  onSelect?: (index: number | null) => void
  insets?: Insets
  glideTo?: { building: Building } | null
  rotating?: boolean
  pageScrolls?: boolean
  children?: ReactNode
}

let has3D: boolean | undefined
const supports3D = () =>
  (has3D ??= document.createElement('canvas').getContext('webgl2') !== null)

/** The whole 3D view. Give it a new `key` for each city, so the camera and animation start over. */
export function CityScene({
  layout,
  layer,
  name,
  showLanguage = false,
  selected = null,
  onSelect,
  insets = NO_INSETS,
  glideTo = null,
  rotating = false,
  pageScrolls = false,
  children,
}: CitySceneProps) {
  const [hovered, setHovered] = useState<number | null>(null)
  const reducedMotion = useReducedMotion()
  const layerColors = useMemo(
    () => layout.buildings.map((building) => new Color(layer.colorOf(building.file))),
    [layout, layer],
  )

  useEffect(() => {
    if (!onSelect) return
    const deselect = (event: KeyboardEvent) => event.key === 'Escape' && onSelect(null)
    window.addEventListener('keydown', deselect)
    return () => window.removeEventListener('keydown', deselect)
  }, [onSelect])

  if (!supports3D()) {
    return (
      <p className="flex h-full items-center justify-center p-8">
        This browser can't show 3D graphics. Turn on hardware acceleration or try another browser.
      </p>
    )
  }
  return (
    <Canvas
      flat // no tone mapping, so the design tokens keep their exact colors
      shadows="percentage"
      frameloop="demand" // draw only when something changes
      dpr={[1, 2]}
      camera={{ fov: FIELD_OF_VIEW }}
      // The controls block touch scrolling on the canvas. Allow it again on pages that scroll.
      className={pageScrolls ? '[&_canvas]:touch-pan-y!' : undefined}
      onPointerMissed={() => onSelect?.(null)}
    >
      <Site layout={layout} insets={insets} />
      <Sun layout={layout} />
      <Districts districts={layout.districts} />
      <DistrictLabels districts={layout.districts} rootName={name} />
      {layout.buildings.length > 0 && (
        <Buildings
          buildings={layout.buildings}
          districtCount={layout.districts.length}
          layerColors={layerColors}
          hovered={hovered}
          selected={selected}
          reducedMotion={reducedMotion}
          onHover={setHovered}
          onSelect={onSelect}
        />
      )}
      {selected !== null && <SurveyPin building={layout.buildings[selected]} />}
      {hovered !== null && (
        <HoverLabel
          building={layout.buildings[hovered]}
          hasPin={hovered === selected}
          showLanguage={showLanguage}
        />
      )}
      <CameraControls
        layout={layout}
        reducedMotion={reducedMotion}
        insets={insets}
        glideTo={glideTo}
        rotating={rotating && !reducedMotion}
        pageScrolls={pageScrolls}
      />
      {children}
    </Canvas>
  )
}

// The grid sits under transparent shadows, so a softened line color is mixed here instead of
// using transparency. Both ends are design tokens.
const gridLine = (strength: number) =>
  new Color(colors.plan).lerpColors(new Color(colors.plan), new Color(colors.survey), strength)
const FINE_LINE = gridLine(0.3)
const MAIN_LINE = gridLine(0.5)

/** The blueprint: an endless ground in the page color, its grid, and the fog that hides its end. */
function Site({ layout, insets }: { layout: CityLayout; insets: Insets }) {
  const distance = useStartDistance(layout, insets)
  return (
    <>
      <color attach="background" args={[colors.plan]} />
      <fog attach="fog" args={[colors.plan, distance * 1.4, distance * 4]} />
      <Grid
        infiniteGrid
        cellSize={1}
        cellThickness={0.6}
        cellColor={FINE_LINE}
        sectionSize={5}
        sectionThickness={1}
        sectionColor={MAIN_LINE}
        fadeDistance={distance * 3}
        fadeStrength={1.5}
      />
      <ContactShadows
        frames={1} // the platforms never move, so one drawing is enough
        position-y={-0.01} // it looks up from here, so it must be below the city's base
        scale={layout.width * 1.6}
        far={2}
        blur={2.4}
        opacity={0.75}
        resolution={1024}
        color={colors['plan-deep']}
      />
    </>
  )
}

const SUN_DIRECTION = [-0.62, 1.15, 0.5] // high, from the front left
const SUN_COLOR = '#FFF6EA' // warm-neutral
// The sky's color and strength are chosen so that sun plus sky adds up to neutral white on a flat
// roof. Roofs then show their exact color, which is what makes them match the legend.
const SKY_COLOR = '#EBF4FF'
const SUN_STRENGTH = 0.66
const SKY_STRENGTH = 0.552

/** One high sun with soft ambient light. */
function Sun({ layout }: { layout: CityLayout }) {
  const light = useRef<DirectionalLight>(null!)
  const { gl } = useThree()
  const reach = (layout.width / 2) * Math.SQRT2 + 1

  useLayoutEffect(() => {
    // Shadows are redrawn only when buildings move. Buildings sets needsUpdate.
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
    light.current.shadow.camera.updateProjectionMatrix()
  }, [gl, reach])

  return (
    <>
      <ambientLight color={SKY_COLOR} intensity={Math.PI * SKY_STRENGTH} />
      <directionalLight
        ref={light}
        color={SUN_COLOR}
        intensity={Math.PI * SUN_STRENGTH}
        position={SUN_DIRECTION.map((axis) => axis * reach * 2) as [number, number, number]}
        castShadow
        shadow-mapSize={layout.buildings.length > 500 ? [4096, 4096] : [2048, 2048]}
        shadow-normalBias={0.02}
        shadow-bias={-0.0004}
        shadow-camera-left={-reach}
        shadow-camera-right={reach}
        shadow-camera-top={reach}
        shadow-camera-bottom={-reach}
        shadow-camera-near={0.1}
        shadow-camera-far={reach * 5}
      />
      <mesh rotation-x={-Math.PI / 2} position-y={0.008} receiveShadow>
        <planeGeometry args={[layout.width * 2, layout.depth * 2]} />
        <shadowMaterial color={colors['plan-deep']} opacity={0.55} depthWrite={false} />
      </mesh>
    </>
  )
}
