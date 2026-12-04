import { Canvas } from '@react-three/fiber'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Color } from 'three'
import { useReducedMotion } from '../useMediaQuery'
import { Borders } from './Borders'
import { Buildings } from './Buildings'
import {
  CameraControls,
  FIELD_OF_VIEW,
  NO_INSETS,
  type Insets,
} from './CameraControls'
import type { Layer } from './colorModes'
import { SunAndSky } from './SunAndSky'
import { DistrictLabels } from './DistrictLabels'
import { HoverLabel } from './HoverLabel'
import { Land } from './Land'
import type { Building, CityLayout } from './layout'
import { MapPin } from './MapPin'
import { Surroundings } from './Surroundings'

interface CitySceneProps {
  layout: CityLayout
  layer: Layer
  showLanguage?: boolean
  selected?: number | null // index into layout.buildings
  /** Without this, buildings can't be selected. */
  onSelect?: (index: number | null) => void
  insets?: Insets
  glideTo?: { building: Building } | null
  rotating?: boolean
  /** Stops everything that moves by itself, for example while the scene is out of sight. */
  paused?: boolean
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
  showLanguage = false,
  selected = null,
  onSelect,
  insets = NO_INSETS,
  glideTo = null,
  rotating = false,
  paused = false,
  pageScrolls = false,
  children,
}: CitySceneProps) {
  const [hovered, setHovered] = useState<number | null>(null)
  const reducedMotion = useReducedMotion()
  const layerColors = useMemo(
    () => {
      const { colorOf } = layer
      return colorOf && layout.buildings.map((building) => new Color(colorOf(building.file)))
    },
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
      frameloop="demand" // draw only when something changes, or when the surroundings move
      dpr={[1, 2]}
      camera={{ fov: FIELD_OF_VIEW }}
      // The controls block touch scrolling on the canvas. Allow it again on pages that scroll.
      className={pageScrolls ? '[&_canvas]:touch-pan-y!' : undefined}
      onPointerMissed={() => onSelect?.(null)}
    >
      {/* In the layers that measure something, the light stays neutral, so colors match the legend. */}
      <SunAndSky layout={layout} insets={insets} neutral={layer.colorOf !== null} />
      <Surroundings
        layout={layout}
        moving={!paused && !reducedMotion}
        dayPasses={layer.colorOf === null}
      />
      <Land
        layout={layout}
        quiet={layer.colorOf !== null}
        reducedMotion={reducedMotion}
      />
      <Borders layout={layout} />
      {onSelect && <DistrictLabels districts={layout.districts} />}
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
      {selected !== null && <MapPin building={layout.buildings[selected]} />}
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
