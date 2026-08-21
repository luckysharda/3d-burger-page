'use client'

import { useRef } from 'react'
import Eyebrow from '@/components/ui/Eyebrow'
import DisplayHeading from '@/components/ui/DisplayHeading'
import { useSceneTrigger } from '@/components/scene/useSceneTrigger'
import { gsap, useGSAP, beat } from '@/lib/gsap'
import { BEATS, MOBILE_QUERY, SECTION_ID, pinHeight } from '@/lib/scroll-map'
import { prefersReducedMotion, useMediaQuery } from '@/lib/reduced-motion'

/**
 * 01 — SMASHED TO ORDER. The signature.
 *
 * Three beats on one pinned, scrubbed timeline:
 *   0.00–0.30  dolly    camera pushes in, the glow behind the stack swells
 *   0.30–0.72  explode  eight layers separate (owned by the WebGL scene)
 *   0.72–1.00  copy     the right-hand block lands, layers hold and breathe
 *
 * The burger itself is drawn by components/scene/BurgerLayers into the invisible
 * `slot` div below, so the 3D always lands exactly where CSS puts the box.
 */
export default function SceneSmash() {
  const section = useRef<HTMLElement>(null)
  const slot = useRef<HTMLDivElement>(null)
  const copy = useRef<HTMLDivElement>(null)
  const glow = useRef<HTMLDivElement>(null)
  const tl = useRef<gsap.core.Timeline | null>(null)
  const isMobile = useMediaQuery(MOBILE_QUERY)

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
    vh: pinHeight('smash', isMobile),
    onUpdate: (p) => {
      tl.current?.progress(beat(p, BEATS.smash.copy))
      if (glow.current) {
        const d = beat(p, BEATS.smash.dolly)
        const e = beat(p, BEATS.smash.explode)
        glow.current.style.opacity = String(0.32 + d * 0.34 - e * 0.1)
        glow.current.style.transform = `translate(-50%, -50%) scale(${1 + d * 0.9 + e * 0.35})`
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
      {/* hot key light behind the stack — swells with the dolly, never tints the food */}
      <div
        ref={glow}
        aria-hidden="true"
        className="pointer-events-none absolute left-[30%] top-1/2 h-[54svh] w-[54svh] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-30 blur-[60px] max-lg:left-1/2 max-lg:top-[38%]"
        style={{
          background:
            'radial-gradient(circle, rgba(240,117,31,0.20) 0%, rgba(217,110,40,0.09) 42%, rgba(11,11,12,0) 70%)',
        }}
      />

      {/* The media slot. Empty on purpose — the WebGL scene reads its rect. */}
      <div
        ref={slot}
        aria-hidden="true"
        className="pointer-events-none absolute left-[6vw] top-1/2 h-[30svh] w-[46vw] -translate-y-1/2 max-lg:left-[10vw] max-lg:top-[38%] max-lg:h-[22svh] max-lg:w-[80vw]"
      />

      <div className="shell pointer-events-none relative flex h-full items-center">
        <div
          ref={copy}
          className="pointer-events-auto ml-auto w-full max-w-[26rem] opacity-0 lg:w-[36%] lg:max-w-[30rem] max-lg:absolute max-lg:bottom-[8svh] max-lg:left-0 max-lg:right-0 max-lg:mx-auto max-lg:max-w-none max-lg:px-[var(--gutter)]"
        >
          <Eyebrow numeral="01" tone="light" className="mb-6" />
          <DisplayHeading
            as="h2"
            lines={['SMASHED', 'TO ORDER']}
            className="text-bone"
            size="display"
          />
          <p
            data-scene-body
            className="body-copy mt-6 max-w-[34ch] text-[var(--bone-72)]"
            id="smash-heading-desc"
          >
            A hot All Star smash burger with melted American, thick-cut bacon, flattop
            onions, and house sauce.
          </p>
          <span id="smash-heading" className="sr-only">
            Smashed to order
          </span>
        </div>
      </div>
    </section>
  )
}
