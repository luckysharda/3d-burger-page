'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { FALLBACK_ATTR, flightSlot, type FlightSlotId } from '@/lib/flight'
import {
  ASSEMBLED_RECT,
  EXPLODED_RECT,
  FULL_RECT,
  SEQ,
  seqSrc,
  type FocusRect,
} from '@/lib/sequence'
import { BEATS, FLIGHT, SECTION_ID } from '@/lib/scroll-map'
import { beat, clamp01, gsap, invLerp, lerp } from '@/lib/gsap'
import { prefersReducedMotion, useReducedMotion } from '@/lib/reduced-motion'
import { useScrollIntent } from '@/lib/scroll-intent'
import { sceneProgress } from './useSceneStore'
import { framesOf, primeFrame, subscribeFrames } from './sequence-store'

/**
 * The one persistent burger — phase 2's flight layer.
 *
 * A single fixed canvas carries the sequence frames across the whole page:
 * assembled in the hero, flown to scene 01, scrubbed apart, held exploded
 * under The Stack's callouts, flown on and scrubbed back together in the
 * combo scene, then faded into the WebGL box. Sections only provide DOM
 * slots (lib/flight.ts); this component measures them LIVE every tick, so
 * pinned, transformed and resized layouts all keep the burger glued.
 *
 * The canvas never moves by layout — only the wrapper's transform moves and
 * scales it (compositor-only motion; the canvas repaints only when the film
 * frame changes). The frames are alpha cutouts registered on one shared
 * crop, so a pose's focus rect (lib/sequence.ts) can be mapped onto a slot
 * with a plain uniform scale — everything outside it is transparent pixels.
 *
 * z-[6]: above the WebGL stage (z-[1]) and the combo trio portal (z-[5]),
 * below the nav (z-50).
 *
 * Under reduced motion this renders nothing — the sections' stills are the
 * reduced experience, and none of the frames is fetched.
 */

type Box = { left: number; top: number; width: number; height: number }

const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2

const lerpRect = (a: Box, b: Box, t: number): Box => ({
  left: lerp(a.left, b.left, t),
  top: lerp(a.top, b.top, t),
  width: lerp(a.width, b.width, t),
  height: lerp(a.height, b.height, t),
})

const lerpFocus = (a: FocusRect, b: FocusRect, t: number): FocusRect => ({
  x: lerp(a.x, b.x, t),
  y: lerp(a.y, b.y, t),
  w: lerp(a.w, b.w, t),
  h: lerp(a.h, b.h, t),
})

const STORE_KEY = 'burger'
const LAST = SEQ.frames - 1

export default function BurgerFlight() {
  const [mounted, setMounted] = useState(false)
  const reduced = useReducedMotion()
  const intent = useScrollIntent()

  const wrapper = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  /** CSS size of the canvas box — the units the focus-rect math runs in */
  const cssSize = useRef({ w: 0, h: 0 })
  const film = useRef(0)
  /** frame value (film × (frames-1)) last actually painted; NaN = never */
  const paintedF = useRef(Number.NaN)
  const lastTransform = useRef('')
  const lastOpacity = useRef('')
  const lastVisibility = useRef('hidden')
  const heroFallbackGone = useRef(false)
  const stackFallbackGone = useRef(false)

  useEffect(() => setMounted(true), [])

  const paint = useCallback(() => {
    const c = canvas.current
    if (!c || c.width === 0) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    const loaded = framesOf(STORE_KEY, SEQ.frames)
    if (!loaded.some(Boolean)) return

    const f = clamp01(film.current) * LAST
    const nearest = (want: number) => {
      for (let d = 0; d < SEQ.frames; d++) {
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
      ctx.globalAlpha = f - Math.floor(f)
      ctx.drawImage(loaded[i1]!, 0, 0, c.width, c.height)
      ctx.globalAlpha = 1
    }
    paintedF.current = f
  }, [])

  // The two resting poses load ahead of scroll intent: the hero needs frame 0
  // for its first paint, and a deep link into The Stack needs the exploded
  // pose immediately — without it the assembled frame would paint into an
  // exploded crop.
  useEffect(() => {
    if (prefersReducedMotion()) return
    primeFrame(STORE_KEY, SEQ.frames, seqSrc, 0)
    primeFrame(STORE_KEY, SEQ.frames, seqSrc, LAST)
  }, [])

  // Full film load gated on scroll intent — the hero image owns first-load
  // bandwidth. Each arriving frame may be a closer crossfade neighbour.
  useEffect(() => {
    if (!intent || prefersReducedMotion()) return
    return subscribeFrames(STORE_KEY, SEQ.frames, seqSrc, paint)
  }, [intent, paint])

  // backing store at DPR resolution for the fixed 86svh box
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
    // zeroing clientWidth — which is what cssSize (and the whole transform
    // math) is measured from. Hidden must still mean laid out.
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

    const fadeFallbacks = (id: 'hero' | 'stack') => {
      document.querySelectorAll<HTMLElement>(`[${FALLBACK_ATTR}="${id}"]`).forEach((el) => {
        el.style.transition = 'opacity 200ms'
        el.style.opacity = '0'
      })
    }

    const rectOf = (id: FlightSlotId): Box | null => {
      const el = flightSlot(id)
      if (!el) return null
      const r = el.getBoundingClientRect()
      return r.width > 0 && r.height > 0 ? r : null
    }

    const update = () => {
      if (!wrapper.current || !canvas.current) return

      const loaded = framesOf(STORE_KEY, SEQ.frames)

      // fallback stills hand off only once the exact pose they cover can
      // paint — one querySelectorAll per state flip, never re-queried
      if (!heroFallbackGone.current && loaded[0]) {
        heroFallbackGone.current = true
        fadeFallbacks('hero')
      }
      if (!stackFallbackGone.current && loaded[LAST]) {
        stackFallbackGone.current = true
        fadeFallbacks('stack')
      }

      const vh = window.innerHeight
      const topOf = (id: string) =>
        document.getElementById(id)?.getBoundingClientRect().top
      const topSmash = topOf(SECTION_ID.smash)
      const topStack = topOf(SECTION_ID.stack)
      const topCombo = topOf(SECTION_ID.combo)
      if (topSmash === undefined || topStack === undefined || topCombo === undefined) {
        setVisible(false)
        return
      }

      // 0 while a section holds below → 1 at its pin start; clamped 1 while
      // pinned and after. The pin spacers make the windows between pin-end and
      // next-pin-start perfectly sequential. A pinned section's top can rest at
      // a subpixel POSITIVE offset (fractional svh heights put pin starts
      // between device pixels), which would hold t at 0.999… for the entire
      // pin — the film would freeze and the pin segment never engage — so
      // anything within 1px counts as arrived.
      const approach = (top: number) => (top <= 1 ? 1 : clamp01((vh - top) / vh))
      const t1 = approach(topSmash)
      const t2 = approach(topStack)
      const t3 = approach(topCombo)
      const p1 = sceneProgress('smash').current
      const p3 = sceneProgress('combo').current

      let R: Box | null = null
      let F: FocusRect
      let f = 0
      let arc = 0
      let opacity = 1
      // which pose must have decoded before the canvas may replace the
      // section's still; the scrub segments degrade via the nearest-loaded
      // crossfade instead
      let needFrame: number | null = null

      // segment select — walk from the latest
      if (t3 >= 1) {
        // COMBO PIN — the film in reverse: exploded → assembled
        R = rectOf('combo')
        F = FULL_RECT
        f = 1 - beat(p3, BEATS.combo.assemble)
        const st = beat(p3, BEATS.combo.stow)
        opacity =
          1 - clamp01((st - FLIGHT.stowFade[0]) / (FLIGHT.stowFade[1] - FLIGHT.stowFade[0]))
        if (opacity <= 0) {
          // the WebGL box's burger item takes over — and every later
          // section, incl. deep links to the footer where p3 rests at 1
          setVisible(false)
          return
        }
      } else if (t3 > 0) {
        // STACK→COMBO FLIGHT
        const e = easeInOutCubic(t3)
        const a = rectOf('stack')
        const b = rectOf('combo')
        R = a && b ? lerpRect(a, b, e) : null
        F = lerpFocus(EXPLODED_RECT, FULL_RECT, e)
        f = 1
        needFrame = LAST
      } else if (t2 >= 1) {
        // STACK PIN — holds the named pose under the callouts
        R = rectOf('stack')
        F = EXPLODED_RECT
        f = 1
        needFrame = LAST
      } else if (t2 > 0) {
        // SMASH→STACK FLIGHT
        const e = easeInOutCubic(t2)
        const a = rectOf('smash')
        const b = rectOf('stack')
        R = a && b ? lerpRect(a, b, e) : null
        F = lerpFocus(FULL_RECT, EXPLODED_RECT, e)
        f = 1
        needFrame = LAST
      } else if (t1 >= 1) {
        // SMASH PIN — the scrub proper picks up where the pre-spin left off
        R = rectOf('smash')
        F = FULL_RECT
        f =
          FLIGHT.preSpin +
          (1 - FLIGHT.preSpin) *
            clamp01(invLerp(BEATS.smash.dolly[0], BEATS.smash.explode[1], p1))
      } else if (t1 > 0) {
        // HERO→SMASH FLIGHT — the burger lifts off and spins in the air
        const e = easeInOutCubic(t1)
        const a = rectOf('hero')
        const b = rectOf('smash')
        R = a && b ? lerpRect(a, b, e) : null
        arc = FLIGHT.arcVh * vh * Math.sin(Math.PI * e)
        F = lerpFocus(ASSEMBLED_RECT, FULL_RECT, e)
        f = FLIGHT.preSpin * e
      } else {
        // HERO HOLD
        R = rectOf('hero')
        F = ASSEMBLED_RECT
        f = 0
        needFrame = 0
      }

      if (!R) {
        setVisible(false)
        return
      }
      if (needFrame !== null && !loaded[needFrame]) {
        // the section's still fallback is showing
        setVisible(false)
        return
      }

      const { w: Cw, h: Ch } = cssSize.current
      if (Cw === 0 || Ch === 0) {
        setVisible(false)
        return
      }

      // focus F maps the canvas onto slot R; slots were built with matching
      // aspects, lerped rects deviate imperceptibly — height-driven uniform
      // scale, center-aligned
      const s = R.height / (F.h * Ch)
      const cx = R.left + R.width / 2
      const cy = R.top + R.height / 2 - arc
      const tx = cx - (F.x + F.w / 2) * Cw * s
      const ty = cy - (F.y + F.h / 2) * Ch * s

      setTransform(`translate3d(${tx}px, ${ty}px, 0) scale(${s})`)
      setOpacity(String(opacity))
      setVisible(true)

      film.current = f
      const frameValue = clamp01(f) * LAST
      if (!(Math.abs(frameValue - paintedF.current) < 0.001)) paint()
    }

    gsap.ticker.add(update)
    return () => gsap.ticker.remove(update)
  }, [mounted, reduced, paint])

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
          style={{ height: '86svh', width: `calc(86svh * ${SEQ.aspect})` }}
        />
      </div>
    </div>,
    document.body,
  )
}
