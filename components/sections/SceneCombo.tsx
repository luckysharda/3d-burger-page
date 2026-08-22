'use client'

/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import DisplayHeading from '@/components/ui/DisplayHeading'
import Eyebrow from '@/components/ui/Eyebrow'
import { useSceneTrigger } from '@/components/scene/useSceneTrigger'
import { flightSlotRef } from '@/lib/flight'
import { beat, clamp01, gsap, lerp, useGSAP } from '@/lib/gsap'
import { BEATS, FLIGHT, SECTION_ID } from '@/lib/scroll-map'
import { SEQ } from '@/lib/sequence'
import { prefersReducedMotion, useReducedMotion } from '@/lib/reduced-motion'

/**
 * 03 — GAME DAY COMBO. The film runs backwards, then the box is packed.
 *
 * Choreography (all windows live in lib/scroll-map.ts, shared with the WebGL
 * box so the two layers can never drift):
 *
 *   open      the lid swings back off the empty tray (WebGL)
 *   assemble  the exploded chicken sandwich re-stacks centre-stage — the same
 *             frames as scene 01, scrubbed in reverse
 *   sides     the fries slide in from the left, the cold coffee from the right
 *   stow      the assembled trio shrinks toward the tray mouth and fades as…
 *   pack      …the WebGL items drop into the tray, one after another
 *
 * Copy hugs the RIGHT here; scene 04 hugs the left, so the rhythm alternates.
 * The scene never fades out — the next scene's ground scales up over it.
 */
export default function SceneCombo() {
  const section = useRef<HTMLElement>(null)
  const slot = useRef<HTMLDivElement>(null)
  const copy = useRef<HTMLDivElement>(null)
  const handoff = useRef<HTMLDivElement>(null)
  const trio = useRef<HTMLDivElement>(null)
  const friesEl = useRef<HTMLImageElement>(null)
  const coffeeEl = useRef<HTMLImageElement>(null)
  const tl = useRef<gsap.core.Timeline | null>(null)
  const trioWrap = useRef<HTMLDivElement>(null)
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
    id: 'combo',
    section,
    slot,
    // the trio lives in a body portal (see below). Visibility, never display:
    // display:none zeroes every rect, and the flight must measure the combo
    // slot before the pin — it flies toward it across the whole previous
    // viewport of scroll.
    onPinToggle: (active) => {
      if (trioWrap.current) trioWrap.current.style.visibility = active ? 'visible' : 'hidden'
    },
    onUpdate: (p) => {
      tl.current?.progress(beat(p, BEATS.combo.copy))

      // the film in reverse (exploded → assembled) is the flight layer's job —
      // it reads sceneProgress('combo') against BEATS.combo.assemble itself

      // sides slide in once the sandwich is coming together
      const s = beat(p, BEATS.combo.sides)
      if (friesEl.current) {
        friesEl.current.style.transform = `translateX(${lerp(-130, 0, s)}%)`
        friesEl.current.style.opacity = String(clamp01(s * 2))
      }
      if (coffeeEl.current) {
        coffeeEl.current.style.transform = `translateX(${lerp(130, 0, s)}%)`
        coffeeEl.current.style.opacity = String(clamp01(s * 2))
      }

      // the whole trio stows: shrinks toward the tray and hands off to WebGL
      const st = beat(p, BEATS.combo.stow)
      if (trio.current) {
        trio.current.style.transform = `translate(${lerp(0, -6, st)}vw, ${lerp(0, 26, st)}svh) scale(${lerp(1, 0.3, st)})`
        // FLIGHT.stowFade is shared with the flight layer so the two fades can never drift
        trio.current.style.opacity = String(
          1 - clamp01((st - FLIGHT.stowFade[0]) / (FLIGHT.stowFade[1] - FLIGHT.stowFade[0])),
        )
      }

      if (handoff.current) {
        const h = beat(p, BEATS.combo.handoff)
        handoff.current.style.opacity = h > 0 ? '1' : '0'
        handoff.current.style.transform = `scale(${0.15 + h * 0.85})`
      }
    },
  })

  return (
    <section
      ref={section}
      id={SECTION_ID.combo}
      aria-labelledby="combo-heading"
      className="relative h-[100svh] w-full overflow-hidden bg-ink"
    >
      {/* brushed steel counter, keyed from the upper left */}
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(to bottom, color-mix(in srgb, var(--color-ink) 55%, transparent), var(--color-ink)), url(/textures/steel.jpg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      />

      {/* the WebGL box draws into this slot */}
      <div
        ref={slot}
        aria-hidden="true"
        className="pointer-events-none absolute left-[2vw] top-1/2 h-[62svh] w-[58vw] -translate-y-1/2 max-lg:left-[3vw] max-lg:top-[42%] max-lg:h-[36svh] max-lg:w-[94vw]"
      />

      {/* The assembling trio portals to <body>: the pinned section carries a
          transform, making it a stacking context whose entire contents paint
          below the fixed WebGL canvas — no z-index inside can win. From the
          body, z-[5] sits above the canvas (z-[1]) and below the nav. Hidden
          via visibility, never display: the flight measures the combo slot's
          rect while still flying in from the previous scene, and display:none
          would zero it. The pin only toggles paint (see onPinToggle). */}
      {!reduced &&
        mounted &&
        createPortal(
          <div
            ref={trioWrap}
            aria-hidden="true"
            style={{ visibility: 'hidden' }}
            className="pointer-events-none fixed inset-0 z-[5]"
          >
            <div
              ref={trio}
              className="absolute left-[6vw] top-[6svh] flex h-[44svh] items-end gap-[2vw] max-lg:left-1/2 max-lg:h-[30svh] max-lg:-translate-x-1/2 short-land:top-[4svh] short-land:h-[34svh]"
            >
              <img
                ref={friesEl}
                src="/box/prop-fries.webp"
                alt=""
                className="h-[52%] w-auto opacity-0"
              />
              {/* the flight paints the burger into this slot; the stow
                  transform shrinking it toward the tray IS the burger-into-box
                  move — no separate animation */}
              <div ref={flightSlotRef('combo')} className="h-full" style={{ aspectRatio: SEQ.aspect }} />
              <img
                ref={coffeeEl}
                src="/box/iced-coffee.png"
                alt=""
                className="h-[62%] w-auto opacity-0"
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
          <DisplayHeading as="h2" lines={['GAME DAY', 'COMBO']} className="text-bone" />
          <span id="combo-heading" className="sr-only">
            Game day combo
          </span>
          <p className="body-copy mt-6 ml-auto max-w-[34ch] text-[var(--bone-72)] max-lg:ml-0 short-land:mt-2">
            The chicken burger rebuilds itself, the fries and cold coffee fall in
            line, and the whole thing is packed fresh for pickup or delivery.
          </p>
        </div>
      </div>

      {/* the next scene's ground, scaling up out of the bottom-right quadrant —
          one image eats the other, never a fade to a solid colour */}
      <div
        ref={handoff}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 origin-bottom-right opacity-0"
        style={{
          backgroundImage:
            'linear-gradient(to bottom, color-mix(in srgb, var(--color-ink) 45%, transparent), var(--color-ink)), url(/textures/steel.jpg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          maskImage: 'radial-gradient(120% 120% at 100% 100%, #000 62%, transparent 100%)',
          WebkitMaskImage:
            'radial-gradient(120% 120% at 100% 100%, #000 62%, transparent 100%)',
        }}
      />
    </section>
  )
}
