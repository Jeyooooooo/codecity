import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import type { IUniform } from 'three'
import type { CityLayout } from './layout'
import { Sky } from './Sky'
import { Trains } from './Trains'
import { Water } from './Water'

interface SurroundingsProps {
  layout: CityLayout
  moving: boolean
  hasTrainSigns: boolean
}

/** Everything that keeps moving around the buildings. */
export function Surroundings({ layout, moving, hasTrainSigns }: SurroundingsProps) {
  const time = useMovingTime(moving)
  return (
    <>
      <Water layout={layout} time={time} />
      <Trains layout={layout} time={time} hasSigns={hasTrainSigns} />
      <Sky layout={layout} time={time} />
    </>
  )
}

const FRAME_MS = 1000 / 30 // enough for slow movements, at half the work
const SLOW_FRAME_MS = 55
const MAX_SLOW_FRAMES = 20
const MAX_STEP_S = 0.1 // after a pause, continue where it stopped

/**
 * Seconds that the surroundings have been moving. The buildings only need a new frame when something
 * changes, so this asks for frames. It gives up on computers that can't keep up, so that the city
 * stays usable.
 */
function useMovingTime(moving: boolean): IUniform<number> {
  const invalidate = useThree((state) => state.invalidate)
  const time = useRef<IUniform<number>>({ value: 0 }).current

  useEffect(() => {
    if (!moving) return
    let request = 0
    let previous = 0
    let drawn = 0
    let slowFrames = 0
    const tick = (now: number) => {
      slowFrames = now - previous > SLOW_FRAME_MS ? slowFrames + 1 : 0
      previous = now
      if (slowFrames > MAX_SLOW_FRAMES) return
      if (now - drawn > FRAME_MS - 4) {
        drawn = now
        invalidate()
      }
      request = requestAnimationFrame(tick)
    }
    request = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(request)
  }, [moving, invalidate])

  useFrame((_, frameTime) => {
    if (moving) time.value += Math.min(frameTime, MAX_STEP_S)
  })
  return time
}
