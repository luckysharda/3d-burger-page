'use client'

import Image from 'next/image'
import { useRef, type CSSProperties } from 'react'
import Callout from '@/components/ui/Callout'
import DisplayHeading from '@/components/ui/DisplayHeading'
import Eyebrow from '@/components/ui/Eyebrow'
import { useSceneTrigger } from '@/components/scene/useSceneTrigger'
import { flightSlotRef } from '@/lib/flight'
import { CALLOUTS, EXPLODED_ASPECT, STILL_EXPLODED } from '@/lib/sequence'
import { beat, gsap, useGSAP } from '@/lib/gsap'
import { BEATS, REVEAL, SECTION_ID } from '@/lib/scroll-map'
import { prefersReducedMotion } from '@/lib/reduced-motion'

/**
 * The vertical rail every leader line stops on, as a 0–1 fraction of the
 * exploded box's width: the right edge of the widest layer. Each line runs its
 * own distance — from its layer's edge out to the rail — so all six *end* on
 * the same x and the labels read as one column instead of a ragged fringe.
 */
const LEADER_RAIL = Math.max(...CALLOUTS.map((c) => c.nxRight))

/**
 * Figure geometry, in one place, as custom properties the whole column reads.
 *
 * The exploded stack is a tall, narrow figure (aspect ≈ 0.36 — see EXPLODE_GAIN
 * in lib/scroll-map.ts), so nothing here may be a fixed pixel constant: the box
 * is sized from the viewport, and the annotation scales with the box.
 *
 *   --fig-h  as tall as the breakpoint wants, but never taller than what is
 *            left of the viewport once the nav, the headline and — below lg —
 *            the two-column label list have been paid for (--fig-reserve).
 *            Below lg that reserve is what keeps the section inside 100svh on
 *            a 320x640 phone; at lg the width cap keeps a tall, narrow window
 *            (an iPad in portrait) from crushing the headline column.
 *   --fig-w  the same box's width. Derived from --fig-h with the exact aspect
 *            the media slot is given, so leader maths and the rendered burger
 *            can't disagree.
 *   --leader-gap    rail → dot, a share of the figure's own width.
 *   --label-rail    what the annotation column needs: that gap plus dot, label
 *                   gutter and the widest label (~194px measured). The lg grid
 *                   reserves it as a real track instead of a blind spacer.
 */
const FIGURE = {
  '--fig-h': 'clamp(9rem, calc(100svh - var(--fig-reserve)), var(--fig-max))',
  '--fig-w': `calc(var(--fig-h) * ${EXPLODED_ASPECT})`,
  '--leader-gap': 'clamp(1.5rem, calc(var(--fig-w) * 0.3), 5.5rem)',
  '--label-rail': 'calc(var(--leader-gap) + 14rem)',
} as CSSProperties

/** Length of one leader: its layer's edge → the shared rail → the gap. */
const leader = (nxRight: number) =>
  `calc(var(--fig-w) * ${LEADER_RAIL - nxRight} + var(--leader-gap))`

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
        <div
          style={FIGURE}
          className="grid grid-cols-1 items-center gap-4 [--fig-max:44svh] [--fig-reserve:26rem] sm:[--fig-max:52svh] sm:[--fig-reserve:23rem] short-land:[--fig-max:34svh] short-land:[--fig-reserve:14rem] lg:h-full lg:gap-8 lg:[--fig-max:min(76svh,58vw)] lg:[--fig-reserve:9rem] lg:grid-cols-[minmax(0,1fr)_auto_minmax(var(--label-rail),1fr)]"
        >
          {/* left: hairline, eyebrow, headline, hairline */}
          <header className="max-lg:pt-2 lg:max-w-[22rem] short-land:pt-0">
            <span data-stack-rule className="mb-4 block h-px w-full origin-left bg-[var(--rule)] lg:mb-6 short-land:mb-1" />
            <Eyebrow dash tone="dark" className="mb-3 lg:mb-5 short-land:mb-1">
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
            <span data-stack-rule className="mt-4 block h-px w-full origin-left bg-[var(--rule)] lg:mt-6 short-land:mt-1" />
            <p className="body-copy mt-6 max-w-[36ch] text-[var(--ink-60)] max-lg:hidden">
              Eight parts, in the order they leave the fryer. Nothing here that
              doesn&apos;t earn its place.
            </p>
          </header>

          {/* centre: the exploded still from the film + its leader lines */}
          <div
            ref={(el) => {
              slot.current = el
              flightSlotRef('stack')(el)
            }}
            className="relative mx-auto h-[var(--fig-h)]"
            style={{ aspectRatio: EXPLODED_ASPECT }}
          >
            {/* alt-text carrier and the reduced-motion / no-JS / pre-decode
                truth. The flight fades it out only once the film's last frame
                has decoded and paints the identical pose in its place, so the
                leader lines keep pointing at the same layers. */}
            <Image
              data-flight-fallback="stack"
              src={STILL_EXPLODED}
              alt="The chicken sandwich exploded into its eight layers: brioche crown, spicy mayo, lettuce, pickles, American cheese, crispy chicken fillet, spicy mayo, toasted bun base"
              fill
              sizes="(min-width: 1024px) 30vw, 60vw"
              className="object-contain"
            />
            <ul className="absolute inset-0 max-lg:hidden">
              {CALLOUTS.map((c) => (
                <Callout
                  key={c.id}
                  label={c.label}
                  sub={c.sub}
                  ny={c.ny}
                  nxRight={c.nxRight}
                  reach={leader(c.nxRight)}
                />
              ))}
            </ul>
          </div>

          {/* right: the annotation column. The callouts overflow the centre
              track to reach it, so this one holds --label-rail open for them —
              the labels give ground to nothing, the figure gives ground first. */}
          <div aria-hidden="true" className="max-lg:hidden" />
        </div>

        {/* mobile: callouts become a plain two-column list under the image */}
        <ul className="grid shrink-0 grid-cols-2 gap-x-4 gap-y-2 pb-3 lg:hidden short-land:grid-cols-4 short-land:gap-y-1 short-land:pb-1">
          {CALLOUTS.map((c) => (
            <li key={c.id} className="border-t border-[var(--rule)] pt-1.5">
              <span className="label block text-[10px] leading-tight text-[var(--ink-60)]">
                {c.label}
              </span>
              <span className="micro mt-0.5 block leading-tight text-[var(--ink-40)] short-land:hidden">{c.sub}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
