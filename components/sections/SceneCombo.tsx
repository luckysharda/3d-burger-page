'use client'

import { useRef } from 'react'
import DisplayHeading from '@/components/ui/DisplayHeading'
import Eyebrow from '@/components/ui/Eyebrow'
import { useSceneTrigger } from '@/components/scene/useSceneTrigger'
import { beat, gsap, useGSAP } from '@/lib/gsap'
import { BEATS, SECTION_ID } from '@/lib/scroll-map'
import { prefersReducedMotion } from '@/lib/reduced-motion'

/**
 * 03 — GAME DAY COMBO. The box opens on scroll.
 *
 * Copy hugs the RIGHT here; scene 04 hugs the left, so the rhythm alternates.
 * The scene does not fade out — the next scene's media scales up out of the
 * bottom-right quadrant and eats this one.
 */
export default function SceneCombo() {
  const section = useRef<HTMLElement>(null)
  const slot = useRef<HTMLDivElement>(null)
  const copy = useRef<HTMLDivElement>(null)
  const handoff = useRef<HTMLDivElement>(null)
  const tl = useRef<gsap.core.Timeline | null>(null)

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
    onUpdate: (p) => {
      tl.current?.progress(beat(p, BEATS.combo.copy))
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
      {/* brushed steel counter, full bleed, keyed from the upper left */}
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

      <div
        ref={slot}
        aria-hidden="true"
        className="pointer-events-none absolute left-[2vw] top-1/2 h-[62svh] w-[58vw] -translate-y-1/2 max-lg:left-[3vw] max-lg:top-[38%] max-lg:h-[38svh] max-lg:w-[94vw]"
      />

      <div className="shell pointer-events-none relative z-10 flex h-full items-center justify-end">
        <div
          ref={copy}
          className="pointer-events-auto w-full max-w-[26rem] text-right opacity-0 lg:w-[34%] lg:max-w-[28rem] max-lg:absolute max-lg:bottom-[8svh] max-lg:left-0 max-lg:right-0 max-lg:mx-auto max-lg:max-w-none max-lg:px-[var(--gutter)] max-lg:text-left"
        >
          <Eyebrow numeral="02" tone="light" className="mb-6 justify-end max-lg:justify-start" />
          <DisplayHeading as="h2" lines={['GAME DAY', 'COMBO']} className="text-bone" />
          <span id="combo-heading" className="sr-only">
            Game day combo
          </span>
          <p className="body-copy mt-6 ml-auto max-w-[34ch] text-[var(--bone-72)] max-lg:ml-0">
            Burgers, sauces, fries, and All Star shakes packed fresh for pickup or
            delivery.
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
