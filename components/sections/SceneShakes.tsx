'use client'

import { useRef } from 'react'
import DisplayHeading from '@/components/ui/DisplayHeading'
import Eyebrow from '@/components/ui/Eyebrow'
import { useSceneTrigger } from '@/components/scene/useSceneTrigger'
import { beat, gsap, useGSAP } from '@/lib/gsap'
import { BEATS, SECTION_ID } from '@/lib/scroll-map'
import { prefersReducedMotion } from '@/lib/reduced-motion'

/**
 * 04 — OVERTIME SHAKES. The same box, played in reverse: it closes, and settles
 * straight-on so the printed lid lands as a hero shot.
 *
 * Copy hugs the LEFT here — scene 03 hugged the right.
 */
export default function SceneShakes() {
  const section = useRef<HTMLElement>(null)
  const slot = useRef<HTMLDivElement>(null)
  const copy = useRef<HTMLDivElement>(null)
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
      t.fromTo(copy.current, { opacity: 0, x: -60 }, { opacity: 1, x: 0, duration: 1, ease: 'expo.out' }, 0)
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
    id: 'shakes',
    section,
    slot,
    onUpdate: (p) => tl.current?.progress(beat(p, BEATS.shakes.copy)),
  })

  return (
    <section
      ref={section}
      id={SECTION_ID.shakes}
      aria-labelledby="shakes-heading"
      className="relative h-[100svh] w-full overflow-hidden bg-ink"
    >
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
        className="pointer-events-none absolute right-[2vw] top-1/2 h-[62svh] w-[56vw] -translate-y-1/2 max-lg:right-[3vw] max-lg:top-[38%] max-lg:h-[38svh] max-lg:w-[94vw]"
      />

      <div className="shell pointer-events-none relative z-10 flex h-full items-center">
        <div
          ref={copy}
          className="pointer-events-auto w-full max-w-[26rem] opacity-0 lg:w-[34%] lg:max-w-[28rem] max-lg:absolute max-lg:bottom-[6svh] max-lg:left-0 max-lg:right-0 max-lg:mx-auto max-lg:max-w-none max-lg:px-[var(--gutter)] short-land:bottom-2"
        >
          <Eyebrow numeral="03" tone="light" className="mb-6" />
          <DisplayHeading as="h2" lines={['OVERTIME', 'SHAKES']} className="text-bone" />
          <span id="shakes-heading" className="sr-only">
            Overtime shakes
          </span>
          <p className="body-copy mt-6 max-w-[34ch] text-[var(--bone-72)]">
            Cold-brew coffee blended thick with soft-serve, capped with cream — the
            lid comes down and it travels.
          </p>
        </div>
      </div>
    </section>
  )
}
