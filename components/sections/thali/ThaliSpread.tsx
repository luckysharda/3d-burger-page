'use client'

import Image from 'next/image'
import { useRef, type CSSProperties } from 'react'
import DisplayHeading from '@/components/ui/DisplayHeading'
import Eyebrow from '@/components/ui/Eyebrow'
import RadialCallout from '@/components/ui/RadialCallout'
import { useSceneTrigger } from '@/components/scene/useSceneTrigger'
import { flightSlotRef } from '@/lib/flight'
import {
  DISHES,
  THALI_ALT,
  THALI_EXPLODED_ASPECT,
  THALI_EXPLODED_RECT,
  THALI_STILL_EXPLODED,
} from '@/lib/thali'
import { beat, gsap, useGSAP } from '@/lib/gsap'
import { BEATS, REVEAL, SECTION_ID } from '@/lib/scroll-map'
import { prefersReducedMotion } from '@/lib/reduced-motion'

/**
 * The pose this section annotates, inside the film's shared crop.
 *
 * Two facts set everything below, and they are measured, not assumed:
 *
 * 1. The slot is the exploded POSE box, not the frame — SequenceFlight lands a
 *    focus rect filling the slot it is given (scale = rect.h / focus.h), so the
 *    slot must carry THALI_EXPLODED_ASPECT for the flight to arrive pixel-true.
 * 2. Every anchor in lib/thali.ts — and both stills — is normalised to the
 *    frame, because scripts/build_thali_sequence.py measures against the union
 *    crop it emits. The burger's pipeline crops its exploded still to the pose,
 *    so The Stack can use the anchors raw; this one does not, so the still is
 *    re-framed in CSS and the anchors are mapped into the pose box here.
 *
 * Both are the same transform, expressed once each: FRAME_IN_BOX for the pixels,
 * bx()/by() for the numbers. Change the pipeline and the manifest moves them
 * together.
 */
const R = THALI_EXPLODED_RECT

/** frame-normalised x/y → fraction of the pose box */
const bx = (n: number) => (n - R.x) / R.w
const by = (n: number) => (n - R.y) / R.h

/** The whole frame, drawn oversized around the slot so the pose fills it exactly. */
const FRAME_IN_BOX: CSSProperties = {
  width: `${(100 / R.w).toFixed(3)}%`,
  height: `${(100 / R.h).toFixed(3)}%`,
  left: `${(-100 * (R.x / R.w)).toFixed(3)}%`,
  top: `${(-100 * (R.y / R.h)).toFixed(3)}%`,
}

/**
 * The dishes in pose-box coordinates, ordered top-down: the leader stagger then
 * sweeps down the platter instead of hopping around it. `edge` is the side the
 * label hangs off — the dish's own outer edge, so the line starts at the food.
 */
const MARKS = DISHES.map((d) => ({
  id: d.id,
  label: d.label,
  sub: d.sub,
  side: d.side,
  edge: bx(d.side === 'left' ? d.nxLeft : d.nxRight),
  y: by(d.ny),
})).sort((a, b) => a.y - b.y)

/**
 * One rail per side, as a fraction of the figure box's width: the outermost
 * edge any dish on that side reaches. Every leader runs its own distance out to
 * its side's rail, so all the labels on one side start on one vertical line.
 * Seeded with the box's own edges so a re-measured manifest with an empty side
 * still yields a finite rail.
 */
const RAIL = {
  left: Math.min(1, ...MARKS.filter((m) => m.side === 'left').map((m) => m.edge)),
  right: Math.max(0, ...MARKS.filter((m) => m.side === 'right').map((m) => m.edge)),
}

/** Length of one leader: the dish's edge → its side's rail → the gap. */
const reach = (m: (typeof MARKS)[number]) =>
  `calc(var(--fig-w) * ${(m.side === 'left' ? m.edge - RAIL.left : RAIL.right - m.edge).toFixed(4)} + var(--leader-gap))`

/**
 * Figure geometry as custom properties the whole block reads. Nothing here is a
 * fixed pixel constant: the box is sized off the viewport and the annotation
 * scales with the box.
 *
 *   --fig-h   as tall as the breakpoint wants, but never taller than what is
 *             left of the viewport once the nav, the title band and — below lg —
 *             the legend have been paid for (--fig-reserve).
 *   --fig-w   the same box's width, derived from --fig-h with the exact aspect
 *             the slot is given, so leader maths and the flown frame agree.
 *   --label-w one width for every label block: the labels line up, and the sub
 *             wraps inside it rather than pushing the rail wider.
 *   --label-rail  what one annotation column needs — gap, dot, gutter, label.
 *                 The lg grid reserves it as a real track on BOTH sides, since
 *                 this figure annotates outward in two directions.
 *
 * Budget, checked at the two hard cases:
 *   320x568  nav 60 + band ~100 + figure 184 + legend ~198 + gaps 16 = 558
 *   640x360  nav 48 + band ~81 + figure 158 + legend ~32 + gaps 16 = 335
 */
const FIGURE = {
  '--fig-h': 'clamp(9rem, calc(100svh - var(--fig-reserve)), var(--fig-max))',
  '--fig-w': `calc(var(--fig-h) * ${THALI_EXPLODED_ASPECT})`,
  '--leader-gap': 'clamp(1.25rem, calc(var(--fig-w) * 0.14), 3.5rem)',
  '--label-w': 'clamp(10rem, 14vw, 13rem)',
  '--label-rail': 'calc(var(--leader-gap) + var(--label-w) + 1rem)',
} as CSSProperties

/**
 * 02 — THE SPREAD. A technical drawing of a thali.
 *
 * Hard cut from the dark spin to flat daylight: the same platter, now held
 * still, and every dish named. The names come from lib/thali.ts verbatim — it
 * is the one place they live, and two of them are still flagged for checking.
 */
export default function ThaliSpread() {
  const section = useRef<HTMLElement>(null)
  const slot = useRef<HTMLDivElement>(null)
  const tl = useRef<gsap.core.Timeline | null>(null)

  useGSAP(
    () => {
      if (prefersReducedMotion()) {
        gsap.set('[data-leader]', { scaleX: 1 })
        gsap.set('[data-leader-dot],[data-leader-label]', { opacity: 1 })
        gsap.set('[data-mask-line]', { clipPath: 'inset(0 0 0 0)', yPercent: 0 })
        gsap.set('[data-spread-rule]', { scaleX: 1 })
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
          '[data-spread-rule]',
          { scaleX: 0 },
          { scaleX: 1, duration: 0.6, stagger: 0.1, ease: 'expo.out' },
          0,
        )
        // lines draw outward from the platter, labels fade in behind them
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
    id: 'thaliSpread',
    section,
    slot,
    onUpdate: (p) => tl.current?.progress(beat(p, BEATS.thaliSpread.annotate)),
  })

  return (
    <section
      ref={section}
      id={SECTION_ID.thaliSpread}
      aria-labelledby="thali-spread-heading"
      className="relative h-[100svh] w-full overflow-hidden bg-cream text-ink"
    >
      {/* one soft warm centre so the cream reads as paper, not as a flat fill */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 h-[86svh] w-[86svh] -translate-x-1/2 -translate-y-1/2"
        style={{
          background:
            'radial-gradient(circle, var(--color-blush) 0%, color-mix(in srgb, var(--color-blush) 40%, transparent) 48%, transparent 72%)',
        }}
      />

      <div className="shell relative z-10 flex h-full flex-col justify-center gap-2 pt-[var(--nav-h)] lg:gap-6">
        {/* the title block of a spec sheet: name on the left, note on the right */}
        <header className="shrink-0">
          <div className="lg:grid lg:grid-cols-12 lg:items-end lg:gap-x-8">
            <div className="lg:col-span-6">
              <span
                data-spread-rule
                className="mb-3 block h-px w-full origin-left bg-[var(--rule)] lg:mb-5 short-land:mb-1"
              />
              <Eyebrow dash tone="dark" className="mb-3 lg:mb-4 short-land:mb-1">
                FIVE ON ONE PLATTER
              </Eyebrow>
              <DisplayHeading as="h2" lines={['THE', 'SPREAD']} size="section" className="text-ink" />
              <span id="thali-spread-heading" className="sr-only">
                The Spread
              </span>
            </div>
            <p className="body-copy max-w-[38ch] text-[var(--ink-60)] max-lg:hidden lg:col-span-5 lg:col-start-8">
              Five pieces on one platter — bread, gravy, curd and two chutneys.
              Torn, dipped, and eaten in whatever order you like.
            </p>
          </div>
          <span
            data-spread-rule
            className="mt-3 block h-px w-full origin-left bg-[var(--rule)] lg:mt-5 short-land:mt-1"
          />
        </header>

        <div
          style={FIGURE}
          className="grid grid-cols-1 items-center [--fig-max:38svh] [--fig-reserve:24rem] sm:[--fig-max:46svh] sm:[--fig-reserve:22rem] short-land:[--fig-max:44svh] short-land:[--fig-reserve:11rem] lg:[--fig-max:min(62svh,40vw)] lg:[--fig-reserve:17rem] lg:grid-cols-[minmax(var(--label-rail),1fr)_auto_minmax(var(--label-rail),1fr)]"
        >
          {/* the two annotation columns. The callouts overflow the centre track
              to reach them, so these hold --label-rail open: the labels give
              ground to nothing, the figure gives ground first. */}
          <div aria-hidden="true" className="max-lg:hidden" />

          <div
            ref={(el) => {
              slot.current = el
              flightSlotRef('thaliSpread')(el)
            }}
            className="relative mx-auto h-[var(--fig-h)]"
            style={{ aspectRatio: THALI_EXPLODED_ASPECT }}
          >
            {/* The still is the whole registered frame, so it is drawn oversized
                and offset until the exploded pose — and nothing else — fills this
                box. That is the same landing the flight computes from
                THALI_EXPLODED_RECT, so the handoff does not move a pixel, and the
                leader lines keep pointing at the same dishes.

                It is also the alt-text carrier and the reduced-motion / no-JS /
                pre-decode truth; the flight fades it only once the frame it needs
                has decoded. */}
            <div className="absolute" style={FRAME_IN_BOX}>
              <Image
                data-flight-fallback="thaliSpread"
                src={THALI_STILL_EXPLODED}
                alt={THALI_ALT}
                fill
                sizes="(min-width: 1024px) 40vw, 70vw"
                className="object-contain"
              />
            </div>

            <ul className="absolute inset-0 max-lg:hidden">
              {MARKS.map((m) => (
                <RadialCallout
                  key={m.id}
                  label={m.label}
                  sub={m.sub}
                  side={m.side}
                  edge={m.edge}
                  ny={m.y}
                  reach={reach(m)}
                />
              ))}
            </ul>
          </div>

          <div aria-hidden="true" className="max-lg:hidden" />
        </div>

        {/* below lg the spokes have nowhere to point: the same five names become
            a plain legend under the figure, in the order the menu lists them */}
        <ul className="grid shrink-0 grid-cols-2 gap-x-4 gap-y-2 pb-3 lg:hidden short-land:grid-cols-5 short-land:gap-x-3 short-land:gap-y-1 short-land:pb-1">
          {DISHES.map((d) => (
            <li key={d.id} className="border-t border-[var(--rule)] pt-1.5">
              <span className="label block text-[10px] leading-tight text-[var(--ink-60)]">
                {d.label}
              </span>
              <span className="micro mt-0.5 block leading-tight text-[var(--ink-40)] short-land:hidden">
                {d.sub}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
