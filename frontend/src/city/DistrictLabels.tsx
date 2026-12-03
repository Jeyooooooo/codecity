import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CanvasTexture, SRGBColorSpace, Vector3, type PerspectiveCamera } from 'three'
import { colors, fonts } from '../theme'
import type { District } from './layout'

const MIN_READABLE_PX = 9 // a name appears once its letters would be about this tall
const MAX_LABELS = 40
const TEXT_SHARE = 0.62 // how much of the platform edge the line of text fills
const TEXTURE_PX = 64
const FONT = `500 ${TEXTURE_PX * 0.72}px ${fonts.mono}`

/** Folder names lying on the front edge of their platforms, shown only when zoomed in enough. */
export function DistrictLabels({ districts, rootName }: { districts: District[]; rootName: string }) {
  const [visible, setVisible] = useState<number[]>([])
  const [fontReady, setFontReady] = useState(false)
  const [flipped, setFlipped] = useState(false)
  const size = useThree((state) => state.size)
  const invalidate = useThree((state) => state.invalidate)
  const lastView = useRef('')

  // Canvas text doesn't wait for web fonts by itself.
  useEffect(() => {
    document.fonts.load(FONT).finally(() => setFontReady(true))
  }, [])
  useEffect(() => invalidate(), [visible, fontReady, flipped, invalidate])

  useFrame(({ camera }) => {
    const view = [...camera.position.toArray(), size.height].map((n) => n.toFixed(2)).join()
    if (view === lastView.current) return
    lastView.current = view

    const next = readableLabels(districts, camera as PerspectiveCamera, size.height)
    setVisible((current) => (current.join() === next.join() ? current : next))
    // Turn the names around when the city is viewed from behind.
    setFlipped(camera.getWorldDirection(new Vector3()).z > 0)
  })

  if (!fontReady) return null
  return visible.map((i) => (
    <Label
      key={i}
      district={districts[i]}
      text={i === 0 ? rootName : districts[i].name}
      flipped={flipped}
    />
  ))
}

/** The nearest labels that are large enough on screen, in a stable order. */
function readableLabels(
  districts: District[],
  camera: PerspectiveCamera,
  screenHeight: number,
): number[] {
  const pixelsPerUnit = screenHeight / (2 * Math.tan((camera.fov * Math.PI) / 360))
  const { x, y, z } = camera.position
  return districts
    .map((district, index) => {
      // Distance to the closest point of the front edge, not to its center
      const dx = Math.max(0, Math.abs(x - district.x) - district.width / 2)
      const distance = Math.hypot(dx, y - district.y, z - (district.z + district.depth / 2))
      return { index, distance, px: (district.labelMargin * TEXT_SHARE * pixelsPerUnit) / distance }
    })
    .filter(({ px }) => px * 0.72 >= MIN_READABLE_PX)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, MAX_LABELS)
    .map(({ index }) => index)
    .sort((a, b) => a - b)
}

interface LabelProps {
  district: District
  text: string
  flipped: boolean
}

function Label({ district, text, flipped }: LabelProps) {
  const height = district.labelMargin * TEXT_SHARE
  const inset = 0.3
  const maxWidth = district.width - 2 * inset
  const label = useMemo(() => drawText(text, maxWidth / height), [text, maxWidth, height])
  useEffect(() => () => label?.texture.dispose(), [label])
  if (!label) return null

  const width = label.aspect * height
  const left = district.x - district.width / 2 + inset + width / 2
  const right = district.x + district.width / 2 - inset - width / 2
  return (
    <mesh
      // Left-aligned from whichever side the viewer is on
      position={[
        flipped ? right : left,
        district.y + district.height + 0.005,
        district.z + district.depth / 2 - district.labelMargin / 2,
      ]}
      rotation={[-Math.PI / 2, 0, flipped ? Math.PI : 0]}
    >
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={label.texture} transparent depthWrite={false} />
    </mesh>
  )
}

/** Draw text on a transparent texture, shortened to fit. Returns null if nothing useful fits. */
function drawText(text: string, maxAspect: number) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')!
  context.font = FONT
  const maxWidth = maxAspect * TEXTURE_PX
  let shown = text
  while (shown.length > 2 && context.measureText(shown).width > maxWidth) {
    shown = `${shown.replace(/…$/, '').slice(0, -1)}…`
  }
  if (shown !== text && shown.length < 4) return null

  canvas.width = Math.ceil(context.measureText(shown).width)
  canvas.height = TEXTURE_PX
  context.font = FONT // resizing a canvas resets its settings
  context.textBaseline = 'middle'
  context.fillStyle = colors['plan-deep']
  context.fillText(shown, 0, TEXTURE_PX / 2)

  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8 // keeps text sharp at low viewing angles
  return { texture, aspect: canvas.width / canvas.height }
}
