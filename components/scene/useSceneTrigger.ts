'use client'

import { useRef, type RefObject } from 'react'
import { ScrollTrigger, useGSAP } from '@/lib/gsap'
import { SCRUB, type SceneId } from '@/lib/scroll-map'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import { sceneProgress, sceneSlot, setSceneActive } from './useSceneStore'
import { invalidateStage } from './Stage'

/**
 * Wires one pinned section to its WebGL scene.
 *
 * - pins the section for `vh` viewport heights
 * - writes normalized progress into the shared ref (no React state, no re-render)
 * - publishes the media slot's DOM rect so the scene knows where to draw
 * - mounts/unmounts the scene as the range is entered and left
 *
 * Under reduced motion the pin is never created: progress is pinned to its end
 * state so the scene renders its final composition as a still image.
 */
export function useSceneTrigger(opts: {
  id: SceneId
  section: RefObject<HTMLElement | null>
  slot: RefObject<HTMLElement | null>
  vh: number
  onUpdate?: (p: number) => void
}) {
  const { id, section, slot, vh } = opts
  const cb = useRef(opts.onUpdate)
  cb.current = opts.onUpdate

  useGSAP(
    () => {
      const el = section.current
      if (!el) return

      const publishSlot = () => {
        const s = slot.current
        if (!s) return
        const r = s.getBoundingClientRect()
        sceneSlot(id).current = { x: r.left, y: r.top, w: r.width, h: r.height }
      }

      if (prefersReducedMotion()) {
        sceneProgress(id).current = 1
        const st = ScrollTrigger.create({
          trigger: el,
          start: 'top bottom',
          end: 'bottom top',
          onToggle: (self) => {
            setSceneActive(id, self.isActive)
            publishSlot()
            invalidateStage()
          },
          onUpdate: () => {
            publishSlot()
            invalidateStage()
          },
        })
        cb.current?.(1)
        return () => st.kill()
      }

      const st = ScrollTrigger.create({
        trigger: el,
        start: 'top top',
        end: () => `+=${vh}%`,
        pin: true,
        pinSpacing: true,
        anticipatePin: 1,
        scrub: SCRUB,
        invalidateOnRefresh: true,
        onToggle: (self) => {
          setSceneActive(id, self.isActive)
          publishSlot()
          invalidateStage()
        },
        onUpdate: (self) => {
          sceneProgress(id).current = self.progress
          publishSlot()
          cb.current?.(self.progress)
          invalidateStage()
        },
        onRefresh: publishSlot,
      })

      return () => st.kill()
    },
    { scope: section, dependencies: [id, vh] },
  )
}
