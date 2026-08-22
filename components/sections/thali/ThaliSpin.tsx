'use client'

import Image from 'next/image'
import { useRef } from 'react'
import Eyebrow from '@/components/ui/Eyebrow'
import DisplayHeading from '@/components/ui/DisplayHeading'
import { useSceneTrigger } from '@/components/scene/useSceneTrigger'
import { flightSlotRef } from '@/lib/flight'
import { gsap, useGSAP, beat } from '@/lib/gsap'
import { BEATS, SECTION_ID } from '@/lib/scroll-map'
import { THALI, THALI_STILL_EXPLODED } from '@/lib/thali'
import { prefersReducedMotion, useReducedMotion } from '@/lib/reduced-motion'

/**
 * 01 — the Chaisto Special, taken apart on the turntable.
 *
 * The film is the asset: 60 registered frames of the thali turning through
 * THALI.spinDeg while the dishes ease out onto evenly spaced spokes, holding
 * alignment and scale because that is what the renderer produced. Scroll maps
 * onto the frame index; nothing here adds motion on top. The platter itself is
 * painted by the persistent flight layer — this section owns the slot rect, the
 * key light and the copy, nothing more.
 *
 *   0.00–0.74  turn    assembled → slow turn → dishes fully separated
 *   0.74–1.00  copy    the right-hand block lands; the spread holds
 *
 * Layout is flex rather than SceneSmash's absolute slot: the flight canvas is a
 * fixed portal above the pinned section's stacking context, so any platter/copy
 * overlap would paint food over the headline. Flex makes the overlap impossible
 * at every width, which is what the platter's height caps below are protecting.
 *
 * Under reduced motion no frame of the sequence is fetched — the section
 * renders the single exploded still instead.
 */
export default function ThaliSpin() {
  const section = useRef<HTMLElement>(null)
  const slot = useRef<HTMLDivElement>(null)
  const copy = useRef<HTMLDivElement>(null)
  const glow = useRef<HTMLDivElement>(null)
  const tl = useRef<gsap.core.Timeline | null>(null)
  const reduced = useReducedMotion()

  useGSAP(
    () => {
      if (prefersReducedMotion()) {
        gsap.set(copy.current, { opacity: 1 })
        gsap.set('[data-mask-line]', { clipPath: 'inset(0 0 0 0)', yPercent: 0 })
        gsap.set('[data-eyebrow-rule]', { scaleX: 1 })
        gsap.set('[data-scene-body]', { opacity: 1, y: 0 })
        return
      }

      const t = gsap.timeline({ paused: true })
      t.fromTo(
        '[data-eyebrow-rule]',
        { scaleX: 0 },
        { scaleX: 1, duration: 0.5, ease: 'expo.out' },
        0,
      )
        .fromTo(
          '[data-mask-line]',
          { clipPath: 'inset(100% 0 0 0)', yPercent: 14 },
          {
            clipPath: 'inset(0% 0 0 0)',
            yPercent: 0,
            duration: 0.7,
            stagger: 0.09,
            ease: 'expo.out',
          },
          0.12,
        )
        .fromTo(
          '[data-scene-body]',
          { opacity: 0, y: 14 },
          { opacity: 1, y: 0, duration: 0.55, ease: 'power2.out' },
          0.45,
        )
      tl.current = t
      gsap.set(copy.current, { opacity: 1 })
    },
    { scope: section },
  )

  useSceneTrigger({
    id: 'thaliSpin',
    section,
    slot,
    onUpdate: (p) => {
      // the film frame is the flight layer's job — it reads sceneProgress('thaliSpin')
      tl.current?.progress(beat(p, BEATS.thaliSpin.copy))
      if (glow.current) {
        const turn = beat(p, BEATS.thaliSpin.turn)
        const c = beat(p, BEATS.thaliSpin.copy)
        glow.current.style.opacity = String(0.28 + turn * 0.34 - c * 0.06)
        glow.current.style.transform = `translate(-50%, -50%) scale(${1 + turn * 0.42})`
      }
    },
  })

  return (
    <section
      ref={section}
      id={SECTION_ID.thaliSpin}
      aria-labelledby="thali-spin-heading"
      className="relative h-[100svh] w-full overflow-hidden bg-ink"
    >
      <div className="shell relative z-10 flex h-full flex-col items-center justify-center gap-[3svh] pt-[var(--nav-h)] pb-[4svh] lg:flex-row lg:justify-between lg:gap-[4vw] lg:py-0 short-land:flex-row short-land:gap-[3vw] short-land:pb-2">
        {/* the platter cell. The key light lives inside it so one set of
            positioning rules serves every breakpoint. */}
        <div className="relative flex shrink-0 items-center justify-center">
          <div
            ref={glow}
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 aspect-square w-[135%] -translate-x-1/2 -translate-y-1/2 opacity-30 blur-[64px] max-lg:blur-[44px]"
            style={{
              background:
                'radial-gradient(circle, color-mix(in srgb, var(--color-orange) 24%, transparent) 0%, color-mix(in srgb, var(--color-orange-deep) 17%, transparent) 30%, color-mix(in srgb, var(--color-orange-deep) 6%, transparent) 55%, transparent 74%)',
            }}
          />

          {/* The slot the flight layer paints into: its own aspect, so the film
              can never distort. Height is capped three ways — viewport height,
              viewport width, and a hard pixel ceiling past the shell's max-width
              — because the platter is nearly square and its width is derived
              from its height; without the ceiling it would grow into the copy
              column on wide screens. Empty when the flight owns it. */}
          <div
            ref={(el) => {
              slot.current = el
              flightSlotRef('thaliSpin')(el)
            }}
            className="pointer-events-none relative h-[min(44svh,78vw)] lg:h-[min(84svh,52vw,760px)] short-land:h-[min(76svh,40vw)]"
            style={{ aspectRatio: THALI.aspect }}
          >
            {reduced && (
              <Image
                src={THALI_STILL_EXPLODED}
                alt=""
                fill
                sizes="(min-width: 1024px) 45vw, 80vw"
                className="object-contain"
              />
            )}
          </div>
        </div>

        <div
          ref={copy}
          className="w-full max-w-[34rem] opacity-0 lg:w-[34%] lg:max-w-[28rem] short-land:w-[50%]"
        >
          <Eyebrow numeral="01" tone="light" className="mb-6 short-land:mb-2" />
          <DisplayHeading
            as="h2"
            lines={['TAKEN APART', 'MID-TURN']}
            className="text-bone"
            size="display"
          />
          <p
            data-scene-body
            className="body-copy mt-6 max-w-[34ch] text-[var(--bone-72)] short-land:mt-2 short-land:max-w-[52ch]"
          >
            The Rajasthani plate as it lands at the counter — bread still
            steaming, one bowl for heat, one for cool. Turn it once and every
            part steps out onto its own spoke.
          </p>
          <span id="thali-spin-heading" className="sr-only">
            Taken apart mid-turn
          </span>
        </div>
      </div>
    </section>
  )
}
