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
  /**
   * Fires when the PIN range is entered/left (not the generous mount range).
   * Needed by content that must escape the section: GSAP's pin leaves a
   * transform on the section, which makes it a stacking context, so anything
   * inside paints below the fixed WebGL canvas no matter its z-index. Such
   * content portals to <body> and uses this signal to know when to exist.
   */
  onPinToggle?: (active: boolean) => void
}) {
  const { id, section, slot } = opts
  const cb = useRef(opts.onUpdate)
  cb.current = opts.onUpdate
  const pinCb = useRef(opts.onPinToggle)
  pinCb.current = opts.onPinToggle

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

      // Mounting is deliberately NOT driven by the pinned trigger's isActive.
      // ScrollTrigger reports inactive at exactly its start pixel, so landing
      // there — a deep link, a programmatic scroll — left the canvas blank until
      // the next scroll event. This trigger covers the whole section generously;
      // scenes render independently, so overlapping ranges are harmless.
      const mount = (target: Element) =>
        ScrollTrigger.create({
          trigger: target,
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
          onRefresh: (self) => {
            setSceneActive(id, self.isActive)
            publishSlot()
          },
        })

      if (prefersReducedMotion()) {
        sceneProgress(id).current = 1
        const st = mount(el)
        cb.current?.(1)
        return () => {
          st.kill()
          setSceneActive(id, false)
        }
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
        onToggle: (self) => pinCb.current?.(self.isActive),
        onRefresh: (self) => {
          publishSlot()
          pinCb.current?.(self.isActive)
        },
        onUpdate: (self) => {
          sceneProgress(id).current = self.progress
          publishSlot()
          cb.current?.(self.progress)
          invalidateStage()
        },
      })

      // the pin creates a .pin-spacer around the section; that spacer is what
      // actually moves through the document, so it is the honest mount trigger
      const mountST = mount(el.parentElement ?? el)

      return () => {
        st.kill()
        mountST.kill()
        // ScrollTrigger.kill() does not fire onToggle, so a scene whose section
        // is unmounted — a client-side route change — would stay in the active
        // set and keep rendering over the next page. Retire it explicitly.
        setSceneActive(id, false)
      }
    },
    { scope: section, dependencies: [id] },
  )
}
