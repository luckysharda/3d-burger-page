'use client'

import Image from 'next/image'
import { useRef } from 'react'
import { gsap, useGSAP, EASE } from '@/lib/gsap'
import { REVEAL, SECTION_ID } from '@/lib/scroll-map'
import { flightSlotRef } from '@/lib/flight'
import { ASSEMBLED_ASPECT, STILL_ASSEMBLED } from '@/lib/sequence'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import Eyebrow from '@/components/ui/Eyebrow'
import DisplayHeading from '@/components/ui/DisplayHeading'
import PillButton from '@/components/ui/PillButton'
import GhostButton from '@/components/ui/GhostButton'

/**
 * Static state that must be correct before (and without) JavaScript.
 *
 * - the headline ships embossed — --ink-raised on --ink, readable only by its
 *   1px top highlight — because that IS the design's first beat. GSAP lifts it.
 * - both fallbacks (reduced motion, no scripting) render it straight in --bone,
 *   so the copy is never lost to a machine that won't run the animation.
 * - the media push-in is a CSS keyframe, not a tween: it starts at parse time so
 *   the LCP image is never gated on hydration, and globals.css already collapses
 *   animation-duration under prefers-reduced-motion, flattening it to the end state.
 * - the burger is the flight layer's hero slot (phase 2): the still carries
 *   data-flight-fallback and stays the truth until BurgerFlight has the same
 *   frame decoded on its fixed canvas. That canvas paints above section content
 *   and outside this section's overflow clip, so the slot must sit fully inside
 *   the viewport — no bleed, nothing over it. Every .hero-slot height below is
 *   a min() against both axes for exactly that reason, and the box is sized by
 *   CSS alone, never by the image — CLS 0.
 * - short-land (a phone on its side) must hold copy AND burger inside ~360px of
 *   height: the copy paddings compress via the id-scoped block below, which
 *   outranks the sm: utilities on the same elements, and its position at the
 *   end of the sheet lets the short-land slot height win over the lg one when
 *   a wide-but-short window matches both.
 *
 * Every colour here is a design token. Tailwind v4 emits an `@theme` variable
 * whenever the scanned source references it, and the `var(--color-ink-raised)`
 * below is that reference — the compiled stylesheet carries the variable, so the
 * emboss start state needs no hex fallback behind it.
 *
 * The one literal left in this file is `#F5F3EE` in the GSAP setup below: the
 * colour plugin cannot parse `var()`, so the tween is handed the resolved token
 * and the literal only stands in if the computed style comes back empty.
 */
const HERO_CSS = `
#${SECTION_ID.hero} h1{line-height:.86!important}
#${SECTION_ID.hero} .hl-line{color:var(--color-ink-raised);text-shadow:0 1px 0 var(--rule-dk)}
@media (prefers-reduced-motion:reduce){#${SECTION_ID.hero} .hl-line{color:var(--color-bone);text-shadow:none}}
@media (scripting:none){#${SECTION_ID.hero} .hl-line{color:var(--color-bone);text-shadow:none}}
@keyframes heroMediaIn{0%{opacity:0;transform:scale(1.06)}38%{opacity:1}100%{opacity:1;transform:scale(1)}}
#${SECTION_ID.hero} .hero-media{animation:heroMediaIn 900ms cubic-bezier(.16,1,.3,1) both}
#${SECTION_ID.hero} .hero-slot{height:min(36svh,calc(88vw/${ASSEMBLED_ASPECT}))}
@media (min-width:1024px){#${SECTION_ID.hero} .hero-slot{height:min(52svh,30vw)}}
@media (orientation:landscape) and (max-height:520px){
#${SECTION_ID.hero} .hero-slot{height:min(44svh,26vw)}
#${SECTION_ID.hero} .hero-copy{padding-top:1rem;padding-bottom:1rem}
#${SECTION_ID.hero} .hero-cta{margin-top:1rem}
#${SECTION_ID.hero} .hero-hours{margin-top:.75rem}
}
`

/** SceneSmash's key light, held static — the flight carries the burger between two identical washes. */
const GLOW =
  'radial-gradient(circle, color-mix(in srgb, var(--color-orange) 20%, transparent) 0%, color-mix(in srgb, var(--color-orange-deep) 9%, transparent) 42%, transparent 70%)'

/** Grounding shadow: --ink over the glow reads as shadow, and vanishes against bare ink. */
const GROUND =
  'radial-gradient(50% 50% at 50% 50%, color-mix(in srgb, var(--color-ink) 78%, transparent) 0%, transparent 72%)'

export default function Hero() {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      // The end state is the markup's resting state, so reduced motion is a no-op:
      // un-run `from()` tweens leave everything visible and the stylesheet has
      // already lifted the headline to --bone.
      if (prefersReducedMotion()) return

      // Read the token rather than hardcoding it — GSAP's colour plugin can't
      // parse `var(...)`, so it needs the resolved value. The literal is only a
      // fallback and is --bone's own value.
      const bone =
        getComputedStyle(document.documentElement).getPropertyValue('--color-bone').trim() ||
        '#F5F3EE'

      const tl = gsap.timeline({ defaults: { ease: EASE.out } })

      // 1 — each line wipes up from behind its own mask, still embossed.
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
        // 2 — supporting copy rides in underneath while the headline is still moving.
        .from(
          '[data-hero-fade]',
          { opacity: 0, y: 14, duration: 0.7, stagger: 0.08, ease: 'expo.out' },
          0.3,
        )
        // 3 — only once both masks have landed does the type lift out of the black.
        //     The --rule-dk highlight is left in place: it is invisible under
        //     --bone, and tweening text-shadow risks a structure mismatch against
        //     the browser's computed (colour-first) serialisation.
        .to('[data-mask-line]', { color: bone, duration: 0.6, ease: 'expo.out' }, 1.15)
    },
    { scope: root },
  )

  return (
    <section
      ref={root}
      id={SECTION_ID.hero}
      className="relative flex min-h-[100svh] flex-col overflow-hidden bg-ink pt-[var(--nav-h)]"
    >
      <style dangerouslySetInnerHTML={{ __html: HERO_CSS }} />

      {/* ── COPY ─────────────────────────────────────────────────────────────
          Mobile: natural height, first in the column.
          lg: flex-1 fills the section, then pt-[16svh] biases the optical centre
          down to ~62% of the viewport. The z-10 only orders stacking against the
          decorative glow — copy and burger occupy separate regions, because the
          flight canvas paints above anything that strays into the slot. */}
      <div className="hero-copy relative z-10 flex w-full flex-col justify-start pt-7 pb-7 sm:pt-10 sm:pb-9 lg:flex-1 lg:justify-center lg:pt-[16svh] lg:pb-0">
        <div className="shell w-full">
          <div className="lg:grid lg:grid-cols-12 lg:gap-x-8">
            <div className="lg:col-span-6">
              <div data-hero-fade>
                <Eyebrow dash tone="light">
                  CHAISTO
                </Eyebrow>
              </div>

              <DisplayHeading
                as="h1"
                lines={['BUILT LIKE', 'AN ALL-STAR.']}
                className="mt-5 sm:mt-6"
                lineClassName="hl-line"
              />

              <p
                data-hero-fade
                className="body-copy mt-5 max-w-[34ch] text-[color:var(--bone-72)] sm:mt-6 lg:text-[length:1.0625rem]"
              >
                Buttermilk-brined, fried crisp, stacked to order — out the window in six minutes.
              </p>

              {/* min-h-11 = 44px: the label tier + py-3 only makes ~37px on its
                  own, which is under the minimum touch target on a phone. */}
              <div
                data-hero-fade
                className="hero-cta mt-7 flex flex-wrap items-center gap-3 sm:mt-9"
              >
                <PillButton href={`#${SECTION_ID.lineup}`} className="min-h-11">
                  ORDER NOW
                </PillButton>
                <GhostButton href={`#${SECTION_ID.lineup}`} className="min-h-11 text-bone">
                  VIEW MENU
                </GhostButton>
              </div>

              {/* Label tier, but set sentence-case on purpose: the house `.micro`
                  utility force-uppercases and this line reads as a sentence. */}
              <p
                data-hero-fade
                className="hero-hours mt-7 text-[length:var(--t-label)] leading-[1.4] tracking-[0.06em] text-[color:var(--bone-72)] sm:mt-9"
              >
                Open till 2am. Every night.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ── BURGER ───────────────────────────────────────────────────────────
          The flight layer's hero slot: the assembled still this page's one
          burger lifts off from. The still is the no-JS / reduced-motion /
          pre-decode truth; BurgerFlight fades it only once its canvas paints
          the same frame in the same box.
          Mobile: in flow under the copy, centred in the leftover column height —
          the section grows rather than clips, so the box never leaves the page
          edge-on. lg: pulled to the right rail; the top-[10svh]→bottom-0 band
          centres the burger at 55svh. short-land: same right-rail treatment at
          a size a 360px-tall window can hold whole. */}
      <div className="hero-media pointer-events-none relative z-0 flex w-full flex-1 items-center justify-center pt-2 pb-[4svh] lg:absolute lg:top-[10svh] lg:right-[5vw] lg:bottom-0 lg:w-auto lg:flex-none lg:pt-0 lg:pb-0 short-land:absolute short-land:top-[6svh] short-land:right-[4vw] short-land:bottom-0 short-land:w-auto short-land:pt-0 short-land:pb-0">
        <div
          ref={flightSlotRef('hero')}
          className="hero-slot relative"
          style={{ aspectRatio: ASSEMBLED_ASPECT }}
        >
          {/* hot key light behind the sandwich — SceneSmash's, held static */}
          <div
            aria-hidden="true"
            className="absolute top-1/2 left-1/2 h-[150%] w-[150%] -translate-x-1/2 -translate-y-1/2 opacity-25 blur-[60px]"
            style={{ background: GLOW }}
          />
          {/* grounding shadow under the heel */}
          <div
            aria-hidden="true"
            className="absolute bottom-[1%] left-1/2 h-[7%] w-[72%] -translate-x-1/2 blur-md"
            style={{ background: GROUND }}
          />
          <Image
            src={STILL_ASSEMBLED}
            alt="Assembled Chaisto crispy chicken burger — brioche bun, melted American cheese, pickles, lettuce, spicy mayo"
            fill
            priority
            sizes="(min-width: 1024px) 42vw, 88vw"
            className="object-contain"
            data-flight-fallback="hero"
          />
        </div>
      </div>
    </section>
  )
}
