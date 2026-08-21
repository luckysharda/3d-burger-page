'use client'

import Image from 'next/image'
import { useRef } from 'react'
import Eyebrow from '@/components/ui/Eyebrow'
import DisplayHeading from '@/components/ui/DisplayHeading'
import SequenceCanvas, { type SequenceHandle } from '@/components/scene/SequenceCanvas'
import { useSceneTrigger } from '@/components/scene/useSceneTrigger'
import { gsap, useGSAP, beat, invLerp } from '@/lib/gsap'
import { BEATS, SECTION_ID } from '@/lib/scroll-map'
import { SEQ, seqSrc, STILL_EXPLODED } from '@/lib/sequence'
import { prefersReducedMotion, useReducedMotion } from '@/lib/reduced-motion'

/**
 * 01 — the signature, scrubbed straight from the reference film.
 *
 * The film is the asset: ~60 registered alpha cutouts of the chicken sandwich
 * slowly turning while its ingredients separate — gently, precisely, holding
 * alignment and scale, because that is literally what was photographed. Scroll
 * maps onto the frame index; there is no synthetic motion on top.
 *
 *   0.00–0.72  scrub    assembled → slow spin → fully separated
 *   0.72–1.00  copy     the right-hand block lands; the sandwich holds
 *
 * Under reduced motion none of the ~2.4MB of frames is fetched — the section
 * renders the single exploded still instead.
 */
export default function SceneSmash() {
  const section = useRef<HTMLElement>(null)
  const slot = useRef<HTMLDivElement>(null)
  const copy = useRef<HTMLDivElement>(null)
  const glow = useRef<HTMLDivElement>(null)
  const seq = useRef<SequenceHandle>(null)
  const tl = useRef<gsap.core.Timeline | null>(null)
  const reduced = useReducedMotion()

  useGSAP(
    () => {
      if (prefersReducedMotion()) {
        gsap.set(copy.current, { opacity: 1 })
        gsap.set('[data-mask-line]', { clipPath: 'inset(0 0 0 0)', yPercent: 0 })
        gsap.set('[data-eyebrow-rule]', { scaleX: 1 })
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
    id: 'smash',
    section,
    slot,
    onUpdate: (p) => {
      // the whole film scrubs across the dolly + explode windows
      seq.current?.draw(invLerp(BEATS.smash.dolly[0], BEATS.smash.explode[1], p))
      tl.current?.progress(beat(p, BEATS.smash.copy))
      if (glow.current) {
        const d = beat(p, BEATS.smash.dolly)
        const e = beat(p, BEATS.smash.explode)
        glow.current.style.opacity = String(0.32 + d * 0.3 - e * 0.08)
        glow.current.style.transform = `translate(-50%, -50%) scale(${1 + d * 0.6 + e * 0.5})`
      }
    },
  })

  return (
    <section
      ref={section}
      id={SECTION_ID.smash}
      aria-labelledby="smash-heading"
      className="relative h-[100svh] w-full overflow-hidden bg-ink"
    >
      {/* hot key light behind the sandwich — swells as it opens */}
      <div
        ref={glow}
        aria-hidden="true"
        className="pointer-events-none absolute left-[30%] top-1/2 h-[54svh] w-[54svh] -translate-x-1/2 -translate-y-1/2 opacity-30 blur-[60px] max-lg:left-1/2 max-lg:top-[38%]"
        style={{
          background:
            'radial-gradient(circle, color-mix(in srgb, var(--color-orange) 20%, transparent) 0%, color-mix(in srgb, var(--color-orange-deep) 9%, transparent) 42%, transparent 70%)',
        }}
      />

      {/* the film itself, contained by its own aspect so it can never distort */}
      <div
        ref={slot}
        className="pointer-events-none absolute left-[8vw] top-1/2 h-[86svh] -translate-y-1/2 max-lg:left-1/2 max-lg:top-[36%] max-lg:h-[52svh] max-lg:-translate-x-1/2 short-land:h-[78svh]"
        style={{ aspectRatio: SEQ.aspect }}
      >
        {reduced ? (
          <Image
            src={STILL_EXPLODED}
            alt=""
            fill
            sizes="(min-width: 1024px) 40vw, 70vw"
            className="object-contain"
          />
        ) : (
          <SequenceCanvas
            ref={seq}
            storeKey="burger"
            frames={SEQ.frames}
            src={seqSrc}
            className="h-full w-full"
          />
        )}
      </div>

      <div className="shell pointer-events-none relative z-10 flex h-full items-center">
        <div
          ref={copy}
          className="pointer-events-auto ml-auto w-full max-w-[26rem] opacity-0 lg:w-[36%] lg:max-w-[30rem] max-lg:absolute max-lg:bottom-[6svh] max-lg:left-0 max-lg:right-0 max-lg:mx-auto max-lg:max-w-none max-lg:px-[var(--gutter)] short-land:bottom-2"
        >
          <Eyebrow numeral="01" tone="light" className="mb-6 short-land:mb-2" />
          <DisplayHeading
            as="h2"
            lines={['BUILT IN', 'MID-AIR']}
            className="text-bone"
            size="display"
          />
          <p
            data-scene-body
            className="body-copy mt-6 max-w-[34ch] text-[var(--bone-72)] short-land:mt-2 short-land:max-w-[52ch]"
          >
            Crispy chicken under melted American, pickles, shredded lettuce, and
            spicy mayo on a brioche bun — every layer in the order it lands.
          </p>
          <span id="smash-heading" className="sr-only">
            Built in mid-air
          </span>
        </div>
      </div>
    </section>
  )
}
