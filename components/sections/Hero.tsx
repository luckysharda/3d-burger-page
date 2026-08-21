'use client'

import Image from 'next/image'
import { useRef } from 'react'
import { gsap, useGSAP, EASE } from '@/lib/gsap'
import { REVEAL, SECTION_ID } from '@/lib/scroll-map'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import Eyebrow from '@/components/ui/Eyebrow'
import DisplayHeading from '@/components/ui/DisplayHeading'
import PillButton from '@/components/ui/PillButton'
import GhostButton from '@/components/ui/GhostButton'

/** LQIP inlined from public/hero/hero-burger-blur.txt — a client component can't read the FS. */
const HERO_BLUR =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/2wBDARUXFx4aHjshITt8U0ZTfHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHz/wAARCAAQABQDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDG0+AvIJZIGkhGck5C59zVq9gikiYw24DjoEbcT+FP0/UbBdD+x3Urq5lLEKp4Hbmn2t/pkF7FKrsAh+8+ePwxWMovmTNlJcrMBwUYqwKsOoIwRRU+q3CXGqXU0TbkeQlW9RRWhmf/2Q=='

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
`

/** Left-hand scrim. Holds ~0.86 through the copy column, then lets the burger through. */
const SCRIM =
  'linear-gradient(90deg,var(--color-ink) 0%,var(--color-ink) 30%,color-mix(in srgb,var(--color-ink) 86%,transparent) 50%,color-mix(in srgb,var(--color-ink) 42%,transparent) 74%,transparent 100%)'

/** Mobile only: softens the seam where the black copy block meets the photograph. */
const TOP_FADE =
  'linear-gradient(180deg,var(--color-ink) 0%,color-mix(in srgb,var(--color-ink) 55%,transparent) 46%,transparent 100%)'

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
          down to ~62% of the viewport. z-10 keeps it over the absolute media. */}
      <div className="relative z-10 flex w-full flex-col justify-start pt-7 pb-7 sm:pt-10 sm:pb-9 lg:flex-1 lg:justify-center lg:pt-[16svh] lg:pb-0">
        <div className="shell w-full">
          <div className="lg:grid lg:grid-cols-12 lg:gap-x-8">
            <div className="lg:col-span-6">
              <div data-hero-fade>
                <Eyebrow dash tone="light">
                  ALL STAR BURGERS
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
                Smashed on the flattop, stacked to order, out the window in six minutes.
              </p>

              {/* min-h-11 = 44px: the label tier + py-3 only makes ~37px on its
                  own, which is under the minimum touch target on a phone. */}
              <div data-hero-fade className="mt-7 flex flex-wrap items-center gap-3 sm:mt-9">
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
                className="mt-7 text-[length:var(--t-label)] leading-[1.4] tracking-[0.06em] text-[color:var(--bone-72)] sm:mt-9"
              >
                Open till 2am. Every night.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* ── MEDIA ────────────────────────────────────────────────────────────
          Mobile: takes the remaining column height, then -mb-[14svh] pushes its
          own box past the clipped section edge so the bun runs off the bottom.
          lg: pulled out of flow against the right rail, bottom extended 26% below
          the frame for the same bleed. The box is always sized by CSS, never by
          the image, so there is nothing to reflow — CLS 0. */}
      <div className="relative z-0 -mb-[14svh] min-h-[40svh] w-full flex-1 overflow-hidden sm:min-h-[46svh] md:min-h-[52svh] lg:absolute lg:top-0 lg:right-0 lg:-bottom-[26%] lg:mb-0 lg:min-h-0 lg:w-[56%] lg:flex-none xl:w-[62%]">
        <Image
          src="/hero/hero-burger.jpg"
          alt="Double smash burger with melted American cheese, bacon and grilled onions on a sesame brioche bun, on parchment over a dark walnut table"
          fill
          priority
          sizes="(min-width: 1280px) 62vw, (min-width: 1024px) 56vw, 100vw"
          placeholder="blur"
          blurDataURL={HERO_BLUR}
          className="hero-media object-cover object-[50%_46%]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[26%] lg:hidden"
          style={{ backgroundImage: TOP_FADE }}
        />
      </div>

      {/* Desktop scrim. Keeps the headline off the parchment where the copy
          column and the burger's left shoulder get close (worst case ~1024px). */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 z-[1] hidden w-[80%] lg:block"
        style={{ backgroundImage: SCRIM }}
      />
    </section>
  )
}
