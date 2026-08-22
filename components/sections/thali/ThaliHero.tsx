'use client'

import Image from 'next/image'
import { useRef, type MouseEvent } from 'react'
import { gsap, useGSAP, EASE } from '@/lib/gsap'
import { REVEAL, SECTION_ID } from '@/lib/scroll-map'
import { flightSlotRef } from '@/lib/flight'
import { THALI_ALT, THALI_ASSEMBLED_ASPECT, THALI_STILL_ASSEMBLED } from '@/lib/thali'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import Eyebrow from '@/components/ui/Eyebrow'
import DisplayHeading from '@/components/ui/DisplayHeading'
import PillButton from '@/components/ui/PillButton'
import GhostButton from '@/components/ui/GhostButton'
import Wordmark from '@/components/brand/Wordmark'

/**
 * The Special's opening frame: the announcement, and the thali the flight
 * layer lifts off from.
 *
 * Structurally this is the home hero — copy left, dish right, one slot the
 * persistent canvas takes over — but the beat is different. The home hero
 * states what the place is; this one announces a dish, so the lockup comes
 * before the headline and the headline names the place the food is from.
 *
 * Static state that must be correct before (and without) JavaScript:
 *
 * - the headline ships visible. `.mask-line` rests at `inset(0)`, GSAP only
 *   animates *from* a closed mask, so no-JS and reduced-motion both land on
 *   the finished state with nothing to undo. Unlike the burger hero there is
 *   no emboss here — an announcement should read on first paint, not resolve.
 * - the media push-in is a CSS keyframe, not a tween: it starts at parse time
 *   so the LCP image is never gated on hydration, and globals.css collapses
 *   animation-duration under prefers-reduced-motion, flattening it to the end.
 * - the platter is the flight layer's `thaliHero` slot. The still carries
 *   data-flight-fallback and stays the truth until ThaliFlight has the same
 *   frame decoded on its fixed canvas.
 *
 * THE SLOT MUST FIT. The flight canvas is fixed-position and paints above
 * section content, so it is not clipped by this section and cannot be allowed
 * to collide with copy or leave the viewport. Every `.thali-slot` height below
 * is therefore a min() against both axes, and the box is sized by CSS alone —
 * never by the image — so CLS stays 0. The plate is portrait (aspect 0.858, so
 * width = 0.858 x height), which is the opposite of the burger's landscape
 * bun: the height cap binds on every breakpoint and the width cap is the
 * guard that keeps a future re-render of the sequence from bleeding sideways.
 *
 * short-land (a phone on its side) has ~360px of height and no column grid —
 * below lg the copy runs full width, so the id-scoped block at the end of the
 * sheet caps it at 58% and pushes the platter into the right rail. That block
 * sits last so its slot height wins over the lg one when a wide-but-short
 * window matches both. It also lifts the paragraph's 34ch measure: a narrow
 * measure buys nothing at 13px and every line it adds is a line the 360px
 * budget cannot pay for.
 */
const HERO_CSS = `
@keyframes thaliMediaIn{0%{opacity:0;transform:scale(1.05)}38%{opacity:1}100%{opacity:1;transform:scale(1)}}
#${SECTION_ID.thaliHero} .thali-media{animation:thaliMediaIn 900ms cubic-bezier(.16,1,.3,1) both}
#${SECTION_ID.thaliHero} .thali-slot{height:min(38svh,calc(86vw/${THALI_ASSEMBLED_ASPECT}))}
@media (min-width:1024px){#${SECTION_ID.thaliHero} .thali-slot{height:min(52svh,34vw)}}
@media (orientation:landscape) and (max-height:520px){
#${SECTION_ID.thaliHero} .thali-slot{height:min(46svh,26vw)}
#${SECTION_ID.thaliHero} .thali-copy{padding-top:.75rem;padding-bottom:.75rem}
#${SECTION_ID.thaliHero} .thali-col{max-width:58%}
#${SECTION_ID.thaliHero} .thali-lockup{margin-top:.5rem}
#${SECTION_ID.thaliHero} .thali-lockup svg{height:24px}
#${SECTION_ID.thaliHero} .thali-col h1{margin-top:.75rem}
#${SECTION_ID.thaliHero} .thali-col p{margin-top:.75rem;max-width:none}
#${SECTION_ID.thaliHero} .thali-cta{margin-top:.875rem}
}
`

/**
 * A soft key light behind the platter. Bone, not orange: the burger hero's
 * glow is its own scene's key light carried forward, and on this page orange
 * belongs to the CTA alone. Low and wide so it reads as room light on ink
 * rather than a halo.
 */
const KEY_LIGHT =
  'radial-gradient(circle, color-mix(in srgb, var(--color-cream) 14%, transparent) 0%, color-mix(in srgb, var(--color-paper) 6%, transparent) 45%, transparent 70%)'

/** The order surface lives on `/`, so this link leaves the route. */
const ORDER_HREF = `/#${SECTION_ID.lineup}`

export default function ThaliHero() {
  const root = useRef<HTMLElement>(null)

  /**
   * A cross-route hash link has to be a full document load. SmoothScroll only
   * settles `#hash` on mount, and on a client-side push it lands the page at
   * the top instead — so a router navigation to /#the-lineup would arrive
   * nowhere near the menu. next/link skips its push when the click is already
   * defaultPrevented, which makes this the escape hatch. Modifier clicks are
   * left alone so cmd-click still opens a tab.
   */
  const hardNav = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    window.location.assign(ORDER_HREF)
  }

  useGSAP(
    () => {
      // The markup's resting state IS the end state, so reduced motion is a
      // no-op: un-run from() tweens leave every line and block visible.
      if (prefersReducedMotion()) return

      const tl = gsap.timeline({ defaults: { ease: EASE.out } })

      // 1 — each headline line wipes up from behind its own mask.
      tl.from(
        '[data-mask-line]',
        {
          clipPath: 'inset(100% 0 0 0)',
          yPercent: 12,
          duration: 0.9,
          stagger: REVEAL.headlineStagger,
          ease: 'expo.out',
        },
        0.1,
      )
        // 2 — the lockup, the eyebrow and the supporting copy ride in under it.
        .from(
          '[data-thali-fade]',
          { opacity: 0, y: 14, duration: 0.7, stagger: 0.08, ease: 'expo.out' },
          0.25,
        )
    },
    { scope: root },
  )

  return (
    <section
      ref={root}
      id={SECTION_ID.thaliHero}
      className="relative flex min-h-[100svh] flex-col overflow-hidden bg-ink pt-[var(--nav-h)]"
    >
      <style dangerouslySetInnerHTML={{ __html: HERO_CSS }} />

      {/* ── COPY ─────────────────────────────────────────────────────────────
          Mobile: natural height, first in the column.
          lg: flex-1 fills the section, then pt-[16svh] biases the optical
          centre down to ~62% of the viewport. z-10 only orders stacking
          against the decorative key light — copy and platter occupy separate
          regions, because the flight canvas paints above anything that strays
          into the slot. */}
      <div className="thali-copy relative z-10 flex w-full flex-col justify-start pt-7 pb-7 sm:pt-10 sm:pb-9 lg:flex-1 lg:justify-center lg:pt-[16svh] lg:pb-0">
        <div className="shell w-full">
          <div className="lg:grid lg:grid-cols-12 lg:gap-x-8">
            <div className="thali-col lg:col-span-6">
              <div data-thali-fade>
                <Eyebrow dash tone="light">
                  INTRODUCING · NEW DISH IN OUR MENU
                </Eyebrow>
              </div>

              {/* The brand moment. The logotype at announcement size with the
                  range name set small on the same baseline — a lockup, not a
                  heading, so the Anton headline below still leads.
                  Sized by height with width auto: Wordmark takes a className
                  and nothing else today, and globals.css already caps every
                  svg at max-width 100% so a wider logotype letterboxes inside
                  the column instead of overflowing it. */}
              <div
                data-thali-fade
                className="thali-lockup mt-4 inline-flex flex-col items-start sm:mt-5"
              >
                <Wordmark className="h-[clamp(30px,6.4vw,72px)] w-auto text-bone" />
                {/* The range name sits UNDER the logotype and tracks out to its
                    width, the way a signboard sets a sub-line — on the baseline
                    beside it, a script's descenders leave it stranded in space. */}
                <span className="label mt-1 w-full text-center tracking-[0.42em] text-[color:var(--bone-72)]">
                  SPECIAL
                </span>
              </div>

              <DisplayHeading
                as="h1"
                lines={['RAJASTHAN,', 'ON A PLATE.']}
                className="mt-5 sm:mt-6"
              />

              <p
                data-thali-fade
                className="body-copy mt-5 max-w-[34ch] text-[color:var(--bone-72)] sm:mt-6 lg:text-[length:1.0625rem]"
              >
                Bejad roti off the griddle: millet and wheat, charred, white butter. Gatte ki
                sabzi, set dahi, two chutneys.
              </p>

              {/* min-h-11 = 44px: the label tier + py-3 only makes ~37px on its
                  own, which is under the minimum touch target on a phone. */}
              <div
                data-thali-fade
                className="thali-cta mt-7 flex flex-wrap items-center gap-3 sm:mt-9"
              >
                <PillButton href={ORDER_HREF} onClick={hardNav} className="min-h-11">
                  ORDER THE SPECIAL
                </PillButton>
                <GhostButton
                  href={`#${SECTION_ID.thaliSpread}`}
                  className="min-h-11 text-bone"
                >
                  SEE THE PLATE
                </GhostButton>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── THALI ────────────────────────────────────────────────────────────
          The flight layer's `thaliHero` slot: the assembled still this page's
          one platter lifts off from. The still is the no-JS / reduced-motion /
          pre-decode truth; ThaliFlight fades it only once its canvas paints
          the same frame in the same box.
          Mobile: in flow under the copy, centred in the leftover column height
          — the section grows rather than clips, so the box never leaves the
          page edge-on. lg: pulled to the right rail; the top-[10svh]→bottom-0
          band centres the platter at 55svh. short-land: the same right rail at
          a size a 360px-tall window can hold whole. */}
      <div className="thali-media pointer-events-none relative z-0 flex w-full flex-1 items-center justify-center pt-2 pb-[4svh] lg:absolute lg:top-[10svh] lg:right-[5vw] lg:bottom-0 lg:w-auto lg:flex-none lg:pt-0 lg:pb-0 short-land:absolute short-land:top-[6svh] short-land:right-[4vw] short-land:bottom-0 short-land:w-auto short-land:pt-0 short-land:pb-0">
        <div
          ref={flightSlotRef('thaliHero')}
          className="thali-slot relative"
          style={{ aspectRatio: THALI_ASSEMBLED_ASPECT }}
        >
          <div
            aria-hidden="true"
            className="absolute top-1/2 left-1/2 h-[150%] w-[150%] -translate-x-1/2 -translate-y-1/2 opacity-70 blur-[64px]"
            style={{ background: KEY_LIGHT }}
          />
          <Image
            src={THALI_STILL_ASSEMBLED}
            alt={THALI_ALT}
            fill
            priority
            sizes="(min-width: 1024px) 30vw, 86vw"
            className="object-contain"
            data-flight-fallback="thaliHero"
          />
        </div>
      </div>
    </section>
  )
}
