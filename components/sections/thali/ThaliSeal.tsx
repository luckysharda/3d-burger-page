'use client'

import { useRef } from 'react'
import DisplayHeading from '@/components/ui/DisplayHeading'
import Eyebrow from '@/components/ui/Eyebrow'
import { useSceneTrigger } from '@/components/scene/useSceneTrigger'
import { beat, gsap, useGSAP } from '@/lib/gsap'
import { BEATS, SECTION_ID } from '@/lib/scroll-map'
import { prefersReducedMotion } from '@/lib/reduced-motion'

/**
 * 04 — SEALED AND SENT. The same box as scene 03, played forward one more beat:
 * the lid comes down over the packed thali and the box turns square to camera.
 *
 * The motion is entirely the WebGL box's (BEATS.thaliSeal.close). This section
 * owns the slot it draws into and the copy — nothing else, so there is no
 * second timeline that could disagree with it.
 *
 * The ground is scene 03's board at a lighter mix; scene 03's handoff paints
 * exactly this gradient as it scales up, so the cut between them is a change of
 * light rather than a change of surface. The two strings must stay identical.
 *
 * Copy hugs the LEFT here — scene 03 hugged the right.
 */
export default function ThaliSeal() {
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
    id: 'thaliSeal',
    section,
    slot,
    onUpdate: (p) => tl.current?.progress(beat(p, BEATS.thaliSeal.copy)),
  })

  return (
    <section
      ref={section}
      id={SECTION_ID.thaliSeal}
      aria-labelledby="thali-seal-heading"
      className="relative h-[100svh] w-full overflow-hidden bg-ink"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(to bottom, color-mix(in srgb, var(--color-ink) 42%, transparent), var(--color-ink)), url(/textures/wood.jpg)',
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      />

      {/* the WebGL box draws into this slot */}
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
          <Eyebrow numeral="03" tone="light" className="mb-6 short-land:mb-2" />
          <DisplayHeading as="h2" lines={['SEALED', 'AND SENT']} className="text-bone" />
          <span id="thali-seal-heading" className="sr-only">
            Sealed and sent
          </span>
          <p className="body-copy mt-6 max-w-[34ch] text-[var(--bone-72)] short-land:mt-2 short-land:max-w-[52ch]">
            Lid down over the whole plate, sealed at the counter — six minutes on
            the pass, whether you carry it home or we bring it to you.
          </p>
        </div>
      </div>
    </section>
  )
}
