'use client'

import Image from 'next/image'
import { useRef } from 'react'
import Callout from '@/components/ui/Callout'
import DisplayHeading from '@/components/ui/DisplayHeading'
import Eyebrow from '@/components/ui/Eyebrow'
import { useSceneTrigger } from '@/components/scene/useSceneTrigger'
import { CALLOUTS, EXPLODED_ASPECT } from '@/lib/burger-layers'
import { beat, gsap, useGSAP } from '@/lib/gsap'
import { BEATS, REVEAL, SECTION_ID } from '@/lib/scroll-map'
import { prefersReducedMotion } from '@/lib/reduced-motion'

const LEADER_REACH = 56

/**
 * 02 — THE STACK. A technical drawing of a sandwich.
 *
 * Hard cut from black to cream: the same exploded burger, now static, lit flat
 * and annotated. The media slot is given exactly EXPLODED_ASPECT so the WebGL
 * burger fills it edge to edge and the callouts can sit at plain percentages of
 * the same box.
 */
export default function Stack() {
  const section = useRef<HTMLElement>(null)
  const slot = useRef<HTMLDivElement>(null)
  const tl = useRef<gsap.core.Timeline | null>(null)

  useGSAP(
    () => {
      if (prefersReducedMotion()) {
        gsap.set('[data-leader]', { scaleX: 1 })
        gsap.set('[data-leader-dot],[data-leader-label]', { opacity: 1 })
        gsap.set('[data-mask-line]', { clipPath: 'inset(0 0 0 0)', yPercent: 0 })
        return
      }
      const t = gsap.timeline({ paused: true })
      t.fromTo(
        '[data-mask-line]',
        { clipPath: 'inset(100% 0 0 0)', yPercent: 12 },
        { clipPath: 'inset(0% 0 0 0)', yPercent: 0, duration: 0.6, stagger: 0.09, ease: 'expo.out' },
        0,
      )
        .fromTo(
          '[data-stack-rule]',
          { scaleX: 0 },
          { scaleX: 1, duration: 0.6, stagger: 0.1, ease: 'expo.out' },
          0,
        )
        // lines draw left-to-right, labels fade in behind them
        .fromTo(
          '[data-leader]',
          { scaleX: 0 },
          { scaleX: 1, duration: 0.5, stagger: REVEAL.calloutStagger, ease: 'expo.out' },
          0.25,
        )
        .fromTo(
          '[data-leader-dot],[data-leader-label]',
          { opacity: 0 },
          { opacity: 1, duration: 0.4, stagger: REVEAL.calloutStagger / 2, ease: 'power2.out' },
          0.37,
        )
      tl.current = t
    },
    { scope: section },
  )

  useSceneTrigger({
    id: 'stack',
    section,
    slot,
    onUpdate: (p) => tl.current?.progress(beat(p, BEATS.stack.annotate)),
  })

  return (
    <section
      ref={section}
      id={SECTION_ID.stack}
      aria-labelledby="stack-heading"
      className="relative h-[100svh] w-full overflow-hidden bg-cream text-ink"
    >
      {/* soft radial blush behind the stack — warmth, not a gradient bridge */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 h-[92svh] w-[92svh] -translate-x-1/2 -translate-y-1/2"
        style={{
          background:
            `radial-gradient(circle, var(--color-blush) 0%, color-mix(in srgb, var(--color-blush) 45%, transparent) 45%, transparent 72%)`,
        }}
      />

      {/* props: fries and a shake bleeding in at the bottom edges, cropped */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[26svh] max-lg:hidden">
        <Image
          src="/box/prop-fries.webp"
          alt=""
          width={760}
          height={554}
          className="absolute -bottom-14 -left-10 w-[22vw] max-w-[280px] opacity-30 max-md:w-[38vw]"
          sizes="22vw"
        />
        <Image
          src="/box/prop-shake.webp"
          alt=""
          width={620}
          height={1133}
          className="absolute -bottom-16 -right-6 w-[13vw] max-w-[170px] opacity-30 max-md:w-[24vw]"
          sizes="13vw"
        />
      </div>

      <div className="shell relative z-10 flex h-full flex-col justify-center gap-2 pt-[var(--nav-h)] lg:gap-0">
        <div className="grid grid-cols-1 items-center gap-4 lg:h-full lg:gap-8 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          {/* left: hairline, eyebrow, headline, hairline */}
          <header className="max-lg:pt-2">
            <span data-stack-rule className="mb-4 block h-px w-full origin-left bg-[var(--rule)] lg:mb-6" />
            <Eyebrow dash tone="dark" className="mb-3 lg:mb-5">
              THE ANATOMY
            </Eyebrow>
            <DisplayHeading
              as="h2"
              lines={['THE', 'STACK']}
              size="section"
              className="text-ink"
            />
            <span id="stack-heading" className="sr-only">
              The Stack
            </span>
            <span data-stack-rule className="mt-4 block h-px w-full origin-left bg-[var(--rule)] lg:mt-6" />
            <p className="body-copy mt-6 max-w-[36ch] text-[var(--ink-60)] max-lg:hidden">
              Eight parts, in the order they hit the flattop. Nothing here that
              doesn&apos;t earn its place.
            </p>
          </header>

          {/* centre: the exploded stack + its leader lines */}
          <div className="relative mx-auto h-[34svh] sm:h-[40svh] lg:h-[66svh]" style={{ aspectRatio: EXPLODED_ASPECT }}>
            <div ref={slot} aria-hidden="true" className="absolute inset-0 -z-10" />
            <ul className="absolute inset-0 max-lg:hidden">
              {CALLOUTS.map((c) => (
                <Callout
                  key={c.id}
                  label={c.label}
                  sub={c.sub}
                  ny={c.ny}
                  nxRight={c.nxRight}
                  reach={LEADER_REACH}
                />
              ))}
            </ul>
          </div>

          {/* right: spacer on desktop — the callouts occupy it via overflow */}
          <div aria-hidden="true" className="max-lg:hidden" />
        </div>

        {/* mobile: callouts become a plain two-column list under the image */}
        <ul className="grid shrink-0 grid-cols-2 gap-x-4 gap-y-2.5 pb-4 lg:hidden">
          {CALLOUTS.map((c) => (
            <li key={c.id} className="border-t border-[var(--rule)] pt-1.5">
              <span className="label block text-[10px] leading-tight text-[var(--ink-60)]">
                {c.label}
              </span>
              <span className="micro mt-0.5 block leading-tight text-[var(--ink-40)]">{c.sub}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
