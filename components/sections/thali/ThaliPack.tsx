'use client'

/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import DisplayHeading from '@/components/ui/DisplayHeading'
import Eyebrow from '@/components/ui/Eyebrow'
import { useSceneTrigger } from '@/components/scene/useSceneTrigger'
import { flightSlotRef } from '@/lib/flight'
import { beat, clamp01, gsap, lerp, useGSAP } from '@/lib/gsap'
import { BEATS, SECTION_ID, THALI_FLIGHT } from '@/lib/scroll-map'
import { THALI, THALI_ASSEMBLED_RECT } from '@/lib/thali'
import { prefersReducedMotion, useReducedMotion } from '@/lib/reduced-motion'

/**
 * 03 — THE THALI, BOXED. The film runs backwards, then the box is packed.
 *
 * Choreography (every window lives in lib/scroll-map.ts, shared with the WebGL
 * box so the two layers can never drift):
 *
 *   open      the lid swings back off the empty tray (WebGL)
 *   gather    the spread thali re-collects onto the platter — scene 02's frames
 *             scrubbed in reverse, painted by the flight layer, not here
 *   sides     the chaas slides in beside the platter
 *   stow      the platter shrinks toward the tray mouth and fades as…
 *   pack      …the WebGL items settle into the tray
 *
 * Copy hugs the RIGHT here; scene 04 hugs the left, so the rhythm alternates.
 * The scene never fades out — scene 04's ground scales up over it.
 */

/**
 * The stow is aimed at where ComboBox actually puts PACKS.thali: left of the
 * tray centre, a little above the rim, and — because the platter plane is 1.02
 * of a 1.78-wide tray — very nearly the size the DOM platter already is. So
 * this is a drop, not a collapse: 0.72 leaves both layers the same size where
 * their fades cross (stow 0.86), which is the only frame where a mismatch would
 * show. The travel itself is two custom properties, because the horizontal
 * component depends on the box's fit and that flips on landscape phones, where
 * the tray is height-bound and its contents sit far closer to the slot centre.
 */
const STOW_SCALE = 0.72

/**
 * The chaas hangs off the platter's MEASURED right edge, not the slot's: the
 * flight fills this slot with the whole frame, inside which the gathered
 * platter occupies THALI_ASSEMBLED_RECT. Deriving both offsets from that rect
 * keeps the glass beside the platter if the render pipeline is re-run.
 */
const CHAAS_POS = {
  left: `${(THALI_ASSEMBLED_RECT.x + THALI_ASSEMBLED_RECT.w) * 100 - 3}%`,
  bottom: `${(1 - (THALI_ASSEMBLED_RECT.y + THALI_ASSEMBLED_RECT.h)) * 100}%`,
} as const

/** Scene 04's ground, carried here by the handoff. The two must stay identical. */
const SEAL_GROUND =
  'linear-gradient(to bottom, color-mix(in srgb, var(--color-ink) 42%, transparent), var(--color-ink)), url(/textures/wood.jpg)'

export default function ThaliPack() {
  const section = useRef<HTMLElement>(null)
  const slot = useRef<HTMLDivElement>(null)
  const copy = useRef<HTMLDivElement>(null)
  const handoff = useRef<HTMLDivElement>(null)
  const trio = useRef<HTMLDivElement>(null)
  const trioWrap = useRef<HTMLDivElement>(null)
  const chaas = useRef<HTMLImageElement>(null)
  const tl = useRef<gsap.core.Timeline | null>(null)
  const [mounted, setMounted] = useState(false)
  const reduced = useReducedMotion()

  useEffect(() => setMounted(true), [])

  useGSAP(
    () => {
      if (prefersReducedMotion()) {
        gsap.set(copy.current, { opacity: 1, x: 0 })
        gsap.set('[data-mask-line]', { clipPath: 'inset(0 0 0 0)', yPercent: 0 })
        gsap.set('[data-eyebrow-rule]', { scaleX: 1 })
        return
      }
      const t = gsap.timeline({ paused: true })
      t.fromTo(copy.current, { opacity: 0, x: 60 }, { opacity: 1, x: 0, duration: 1, ease: 'expo.out' }, 0)
        .fromTo('[data-eyebrow-rule]', { scaleX: 0 }, { scaleX: 1, duration: 0.6, ease: 'expo.out' }, 0.1)
        .fromTo(
          '[data-mask-line]',
          { clipPath: 'inset(100% 0 0 0)', yPercent: 14 },
          { clipPath: 'inset(0% 0 0 0)', yPercent: 0, duration: 0.7, stagger: 0.09, ease: 'expo.out' },
          0.16,
        )
      tl.current = t
    },
    { scope: section },
  )

  useSceneTrigger({
    id: 'thaliPack',
    section,
    slot,
    // the platter lives in a body portal (see below). Visibility, never display:
    // display:none zeroes every rect, and the flight must measure this scene's
    // landing slot while it is still flying in from scene 02.
    onPinToggle: (active) => {
      if (trioWrap.current) trioWrap.current.style.visibility = active ? 'visible' : 'hidden'
    },
    onUpdate: (p) => {
      tl.current?.progress(beat(p, BEATS.thaliPack.copy))

      // the film in reverse (spread → gathered) is the flight layer's job — it
      // reads sceneProgress('thaliPack') against BEATS.thaliPack.gather itself

      // the chaas arrives once the dishes are back on the platter
      const s = beat(p, BEATS.thaliPack.sides)
      if (chaas.current) {
        chaas.current.style.transform = `translateX(${lerp(130, 0, s)}%)`
        chaas.current.style.opacity = String(clamp01(s * 2))
      }

      // the whole tray-bound group stows: down into the box, and hands off
      const st = beat(p, BEATS.thaliPack.stow)
      if (trio.current) {
        trio.current.style.transform = `translate(calc(var(--stow-x, 2vw) * ${st}), calc(var(--stow-y, 12svh) * ${st})) scale(${lerp(1, STOW_SCALE, st)})`
        // THALI_FLIGHT.stowFade is shared with the flight layer so the platter
        // and the glass beside it can never fade apart
        trio.current.style.opacity = String(
          1 -
            clamp01(
              (st - THALI_FLIGHT.stowFade[0]) /
                (THALI_FLIGHT.stowFade[1] - THALI_FLIGHT.stowFade[0]),
            ),
        )
      }

      if (handoff.current) {
        const h = beat(p, BEATS.thaliPack.handoff)
        handoff.current.style.opacity = h > 0 ? '1' : '0'
        handoff.current.style.transform = `scale(${0.15 + h * 0.85})`
      }
    },
  })

  return (
    <section
      ref={section}
      id={SECTION_ID.thaliPack}
      aria-labelledby="thali-pack-heading"
      className="relative h-[100svh] w-full overflow-hidden bg-ink"
    >
      {/* the wooden board the thali is packed on — /special's counter, where the
          burger page's is brushed steel */}
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(to bottom, color-mix(in srgb, var(--color-ink) 58%, transparent), var(--color-ink)), url(/textures/wood.jpg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      />

      {/* the WebGL box draws into this slot — a plain box slot, not a flight one */}
      <div
        ref={slot}
        aria-hidden="true"
        className="pointer-events-none absolute left-[2vw] top-1/2 h-[62svh] w-[58vw] -translate-y-1/2 max-lg:left-[3vw] max-lg:top-[42%] max-lg:h-[36svh] max-lg:w-[94vw]"
      />

      {/* The platter and its glass portal to <body>: the pinned section carries a
          transform, making it a stacking context whose entire contents paint
          below the fixed WebGL canvas — no z-index inside can win. From the
          body, z-[5] sits above the canvas (z-[1]) and below the flight layer
          (z-[6]), which is what paints the platter into the slot. Hidden via
          visibility, never display: the flight measures that slot's rect while
          still flying in from scene 02, and display:none would zero it. The pin
          only toggles paint (see onPinToggle). */}
      {!reduced &&
        mounted &&
        createPortal(
          <div
            ref={trioWrap}
            aria-hidden="true"
            style={{ visibility: 'hidden' }}
            className="pointer-events-none fixed inset-0 z-[5]"
          >
            {/* The wrapper repeats the frame's aspect so the landing box is
                sized by CSS alone — never by intrinsic content, and never by
                whether the chaas prop below resolved. Its rest position is not
                the platter's: the flight fills this box with the whole frame,
                and the platter sits at THALI_ASSEMBLED_RECT inside it, which is
                what left/top are offset for. `translate` (Tailwind) and
                `transform` (the stow) are separate CSS properties, so the
                centring below survives every tick of onUpdate. */}
            <div
              ref={trio}
              className="absolute left-[7vw] top-[2svh] h-[66svh] [--stow-x:2vw] [--stow-y:12svh] max-lg:left-[42%] max-lg:top-[7svh] max-lg:h-[44svh] max-lg:-translate-x-1/2 short-land:[--stow-x:6vw]"
              style={{ aspectRatio: THALI.aspect }}
            >
              {/* the flight paints the thali into this slot; the stow transform
                  carrying it down IS the platter-into-box move — no separate
                  animation, and nothing is ever drawn here */}
              <div
                ref={flightSlotRef('thaliPack')}
                className="h-full w-full"
                style={{ aspectRatio: THALI.aspect }}
              />
              {/* Absolutely positioned, so a missing prop costs nothing: no
                  layout depends on it and the landing slot cannot shift. */}
              <img
                ref={chaas}
                src="/thali/prop-chaas.webp"
                alt=""
                onError={(e) => {
                  e.currentTarget.style.display = 'none'
                }}
                className="absolute h-[30%] w-auto opacity-0"
                style={{ left: CHAAS_POS.left, bottom: CHAAS_POS.bottom }}
              />
            </div>
          </div>,
          document.body,
        )}

      <div className="shell pointer-events-none relative z-10 flex h-full items-center justify-end">
        <div
          ref={copy}
          className="pointer-events-auto w-full max-w-[26rem] text-right opacity-0 lg:w-[34%] lg:max-w-[28rem] max-lg:absolute max-lg:bottom-[6svh] max-lg:left-0 max-lg:right-0 max-lg:mx-auto max-lg:max-w-none max-lg:px-[var(--gutter)] max-lg:text-left short-land:bottom-2"
        >
          <Eyebrow numeral="02" tone="light" className="mb-6 justify-end max-lg:justify-start short-land:mb-2" />
          <DisplayHeading as="h2" lines={['THE THALI,', 'BOXED']} className="text-bone" />
          <span id="thali-pack-heading" className="sr-only">
            The thali, boxed
          </span>
          <p className="body-copy mt-6 ml-auto max-w-[34ch] text-[var(--bone-72)] max-lg:ml-0 short-land:mt-2">
            Every bowl back on the platter, a cold glass of chaas beside it, and
            the whole plate set into the box the minute you order it.
          </p>
        </div>
      </div>

      {/* scene 04's ground, scaling up out of the bottom-right quadrant — one
          board eats the other, never a fade to a solid colour */}
      <div
        ref={handoff}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 origin-bottom-right opacity-0"
        style={{
          backgroundImage: SEAL_GROUND,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          maskImage: 'radial-gradient(120% 120% at 100% 100%, #000 62%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(120% 120% at 100% 100%, #000 62%, transparent 100%)',
        }}
      />
    </section>
  )
}
