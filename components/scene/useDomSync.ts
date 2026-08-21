'use client'

import { useThree } from '@react-three/fiber'
import { useMemo } from 'react'
import type { Slot } from './useSceneStore'

/**
 * Bridge between CSS pixels and world units.
 *
 * The whole page shares one fixed, full-viewport canvas. Sections publish a
 * plain DOM rect ("slot") describing where their media should sit; the scene
 * converts that rect into world coordinates every frame. Layout stays a pure
 * CSS problem, so the 3D lands correctly at every breakpoint for free.
 */
export function useViewportUnits() {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)

  return useMemo(() => {
    const persp = camera as { fov?: number; position: { z: number } }
    const fov = persp.fov ?? 35
    const dist = persp.position.z
    const visibleHeight = 2 * dist * Math.tan((fov * Math.PI) / 360)
    const unitsPerPx = size.height > 0 ? visibleHeight / size.height : 0

    return {
      unitsPerPx,
      visibleHeight,
      visibleWidth: visibleHeight * (size.width / Math.max(size.height, 1)),
      width: size.width,
      height: size.height,
      /** Convert a viewport-relative DOM rect into world centre + size. */
      toWorld(slot: Slot) {
        if (!slot) return null
        const cx = slot.x + slot.w / 2
        const cy = slot.y + slot.h / 2
        return {
          x: (cx - size.width / 2) * unitsPerPx,
          y: (size.height / 2 - cy) * unitsPerPx,
          w: slot.w * unitsPerPx,
          h: slot.h * unitsPerPx,
        }
      },
    }
  }, [camera, size])
}
