'use client'

import { useRef, type RefObject } from 'react'
import { ScrollTrigger, useGSAP } from '@/lib/gsap'
import { MOBILE_QUERY, SCRUB, pinHeight, type SceneId } from '@/lib/scroll-map'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import { sceneProgress, sceneSlot, setSceneActive } from './useSceneStore'
import { invalidateStage } from './frame'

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
  onUpdate?: (p: number) => void
}) {
  const { id, section, slot } = opts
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
        // Only one scene may own the canvas at a time. `top bottom`/`bottom top`
        // spans two viewports, so adjacent sections co-activate and the shared
        // canvas picks the wrong one — the box scene would go missing entirely.
        const st = ScrollTrigger.create({
          trigger: el,
          start: 'top center',
          end: 'bottom center',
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
        // Resolved on every refresh rather than captured at creation: the pin
        // length is breakpoint-dependent, and recreating triggers when the
        // breakpoint flips leaves every later section's start position stale.
        // `vh` is the section's total budget *including* the pinned viewport,
        // so the scrubbed distance is what is left after that first 100vh.
        end: () => {
          const mobile = window.matchMedia(MOBILE_QUERY).matches
          return `+=${Math.max(50, pinHeight(id, mobile) - 100)}%`
        },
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
    { scope: section, dependencies: [id] },
  )
}
