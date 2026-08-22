'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { FALLBACK_ATTR, flightSlot, type FlightSlotId } from '@/lib/flight'
import type { FocusRect } from '@/lib/sequence'
import { clamp01, gsap, lerp } from '@/lib/gsap'
import { prefersReducedMotion, useReducedMotion } from '@/lib/reduced-motion'
import { useScrollIntent } from '@/lib/scroll-intent'
import { framesOf, primeFrame, subscribeFrames } from './sequence-store'

/**
 * One persistent dish, flown between DOM slots — the machine, not the story.
 *
 * A page supplies a `resolve` function: given the live geometry this tick, it
 * answers where the sequence should be, which pose it should frame, and which
 * frame of the film to paint. Everything else — the portal, the canvas, the
 * DPR backing store, frame loading, the crossfaded painter, the compositor-only
 * transform, the fallback-still handoff — is identical for every page and lives
 * here. The burger and the thali differ in choreography, not in mechanism.
 *
 * The canvas never moves by layout; only the wrapper's transform moves and
 * scales it, and the canvas repaints solely when the film frame changes.
 * Frames are alpha cutouts registered on one shared crop, so a pose's focus
 * rect maps onto a slot with a plain uniform scale.
 *
 * z-[6]: above the WebGL stage (z-[1]) and the combo trio portal (z-[5]),
 * below the nav (z-50). Under reduced motion this renders nothing and fetches
 * nothing — the sections' stills are the reduced experience.
 */

export type Box = { left: number; top: number; width: number; height: number }

export const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2

export const lerpRect = (a: Box, b: Box, t: number): Box => ({
  left: lerp(a.left, b.left, t),
  top: lerp(a.top, b.top, t),
  width: lerp(a.width, b.width, t),
  height: lerp(a.height, b.height, t),
})

export const lerpFocus = (a: FocusRect, b: FocusRect, t: number): FocusRect => ({
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
  w: lerp(a.w, b.w, t),
  h: lerp(a.h, b.h, t),
})

/** What one tick of geometry looks like to a page's choreography. */
export type FlightCtx = {
  vh: number
  /** viewport-relative top of a section, or undefined if it is not in the DOM */
  topOf: (domId: string) => number | undefined
  /** live rect of a registered slot, or null if missing or collapsed */
  rectOf: (id: FlightSlotId) => Box | null
  /**
   * 0 while a section is still below, 1 from its pin start onward. A pinned
   * section's top can rest at a subpixel positive offset when svh heights are
   * fractional, which would hold this at 0.999… for a whole pin and freeze the
   * film, so anything within 1px counts as arrived.
   */
  approach: (top: number | undefined) => number
}

export type FlightState = {
  /** where to land; null hides the canvas this tick */
  rect: Box | null
  focus: FocusRect
  /** film progress 0-1 */
  film: number
  opacity?: number
  /** a frame that must be decoded before the canvas may replace a still */
  needFrame?: number | null
  /** lift applied to the landing centre, in px (arcs between scenes) */
  arc?: number
}

type Props = {
  storeKey: string
  frames: number
  src: (i: number) => string
  /** w/h of one frame; the canvas is sized by height and this ratio */
  canvasAspect: number
  /** CSS height of the canvas box, e.g. '86svh' */
  canvasHeight?: string
  /** frames to decode before scroll intent — the resting poses */
  prime?: number[]
  /** data-flight-fallback ids this flight takes over from, keyed by frame */
  fallbacks?: { id: string; frame: number }[]
  resolve: (ctx: FlightCtx) => FlightState | null
}

export default function SequenceFlight({
  storeKey,
  frames,
  src,
  canvasAspect,
  canvasHeight = '86svh',
  prime = [],
  fallbacks = [],
  resolve,
}: Props) {
  const [mounted, setMounted] = useState(false)
  const reduced = useReducedMotion()
  const intent = useScrollIntent()

  const wrapper = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const cssSize = useRef({ w: 0, h: 0 })
  const film = useRef(0)
  const paintedF = useRef(Number.NaN)
  const lastTransform = useRef('')
  const lastOpacity = useRef('')
  const lastVisibility = useRef('hidden')
  const done = useRef(new Set<string>())
  const resolveRef = useRef(resolve)
  resolveRef.current = resolve

  useEffect(() => setMounted(true), [])

  const paint = useCallback(() => {
    const c = canvas.current
    if (!c || c.width === 0) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    const loaded = framesOf(storeKey, frames)
    if (!loaded.some(Boolean)) return

    const f = clamp01(film.current) * (frames - 1)
    const nearest = (want: number) => {
      for (let d = 0; d < frames; d++) {
        if (loaded[want - d]) return want - d
        if (loaded[want + d]) return want + d
      }
      return -1
    }
    const i0 = nearest(Math.floor(f))
    const i1 = nearest(Math.ceil(f))
    if (i0 < 0) return

    ctx.clearRect(0, 0, c.width, c.height)
    ctx.globalAlpha = 1
    ctx.drawImage(loaded[i0]!, 0, 0, c.width, c.height)
    if (i1 !== i0 && loaded[i1]) {
      // a scrub lands between frames; the fractional one on top erases stepping
      ctx.globalAlpha = f - Math.floor(f)
      ctx.drawImage(loaded[i1]!, 0, 0, c.width, c.height)
      ctx.globalAlpha = 1
    }
    paintedF.current = f
  }, [storeKey, frames])

  // resting poses load ahead of scroll intent: a deep link into a later scene
  // must not paint the wrong pose into the right crop
  useEffect(() => {
    if (prefersReducedMotion()) return
    for (const i of prime) primeFrame(storeKey, frames, src, i)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeKey, frames, src])

  useEffect(() => {
    if (!intent || prefersReducedMotion()) return
    return subscribeFrames(storeKey, frames, src, paint)
  }, [intent, storeKey, frames, src, paint])

  useEffect(() => {
    if (!mounted || reduced) return
    const c = canvas.current
    if (!c) return
    const ro = new ResizeObserver(() => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = Math.round(c.clientWidth * dpr)
      const h = Math.round(c.clientHeight * dpr)
      cssSize.current = { w: c.clientWidth, h: c.clientHeight }
      if (w > 0 && h > 0 && (c.width !== w || c.height !== h)) {
        c.width = w
        c.height = h
        paint()
      }
    })
    ro.observe(c)
    return () => ro.disconnect()
  }, [mounted, reduced, paint])

  useEffect(() => {
    if (!mounted || reduced) return

    // visibility, never display: display:none removes the canvas from layout,
    // zeroing clientWidth — which is what every transform here is measured from
    const setVisible = (v: boolean) => {
      const s = v ? 'visible' : 'hidden'
      if (lastVisibility.current === s) return
      lastVisibility.current = s
      if (wrapper.current) wrapper.current.style.visibility = s
    }
    const setOpacity = (v: string) => {
      if (lastOpacity.current === v) return
      lastOpacity.current = v
      if (wrapper.current) wrapper.current.style.opacity = v
    }
    const setTransform = (v: string) => {
      if (lastTransform.current === v) return
      lastTransform.current = v
      if (wrapper.current) wrapper.current.style.transform = v
    }

    const rectOf = (id: FlightSlotId): Box | null => {
      const el = flightSlot(id)
      if (!el) return null
      const r = el.getBoundingClientRect()
      return r.width > 0 && r.height > 0 ? r : null
    }
    const topOf = (domId: string) =>
      document.getElementById(domId)?.getBoundingClientRect().top
    const approach = (top: number | undefined) =>
      top === undefined ? 0 : top <= 1 ? 1 : clamp01((window.innerHeight - top) / window.innerHeight)

    const update = () => {
      if (!wrapper.current || !canvas.current) return
      const loaded = framesOf(storeKey, frames)

      // a still hands over only once the exact pose it covers can be painted
      for (const fb of fallbacks) {
        if (done.current.has(fb.id) || !loaded[fb.frame]) continue
        done.current.add(fb.id)
        document.querySelectorAll<HTMLElement>(`[${FALLBACK_ATTR}="${fb.id}"]`).forEach((el) => {
          el.style.transition = 'opacity 200ms'
          el.style.opacity = '0'
        })
      }

      const st = resolveRef.current({
        vh: window.innerHeight,
        topOf,
        rectOf,
        approach,
      })
      if (!st || !st.rect) return setVisible(false)
      if (st.needFrame != null && !loaded[st.needFrame]) return setVisible(false)
      const opacity = st.opacity ?? 1
      if (opacity <= 0) return setVisible(false)

      const { w: Cw, h: Ch } = cssSize.current
      if (Cw === 0 || Ch === 0) return setVisible(false)

      const { rect: R, focus: F } = st
      const s = R.height / (F.h * Ch)
      const cx = R.left + R.width / 2
      const cy = R.top + R.height / 2 - (st.arc ?? 0)
      const tx = cx - (F.x + F.w / 2) * Cw * s
      const ty = cy - (F.y + F.h / 2) * Ch * s

      setTransform(`translate3d(${tx}px, ${ty}px, 0) scale(${s})`)
      setOpacity(String(opacity))
      setVisible(true)

      film.current = st.film
      const frameValue = clamp01(st.film) * (frames - 1)
      if (!(Math.abs(frameValue - paintedF.current) < 0.001)) paint()
    }

    gsap.ticker.add(update)
    return () => gsap.ticker.remove(update)
  }, [mounted, reduced, paint, storeKey, frames, fallbacks])

  if (!mounted || reduced) return null

  return createPortal(
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[6]">
      <div
        ref={wrapper}
        className="absolute left-0 top-0"
        style={{ transformOrigin: '0 0', willChange: 'transform', visibility: 'hidden' }}
      >
        <canvas
          ref={canvas}
          style={{ height: canvasHeight, width: `calc(${canvasHeight} * ${canvasAspect})` }}
        />
      </div>
    </div>,
    document.body,
  )
}
