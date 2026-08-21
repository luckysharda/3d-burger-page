'use client'

import { useRef } from 'react'
import { gsap, ScrollTrigger, useGSAP, damp } from '@/lib/gsap'
import { MARQUEE, SECTION_ID } from '@/lib/scroll-map'
import { prefersReducedMotion } from '@/lib/reduced-motion'

/** The repeating unit. Kitchen vernacular, three words, one star between each. */
const WORDS = ['SHAKE', 'SMASH', 'SAUCE'] as const

/**
 * Phrases per strip. Each strip must be at least as wide as the widest viewport
 * (2560px) or the loop shows a gap at the seam. At 2560 the type clamps to 11rem
 * (176px) and one phrase runs ~2000px in Anton, so three is a comfortable margin.
 */
const PHRASES_PER_STRIP = 3

/** px/sec of scroll that buys one extra unit of timeScale. ~2400px/s hits the ceiling. */
const VELOCITY_SCALE = 1100

/** How hard the damped timeScale chases its target. Higher = snappier. */
const DAMP_LAMBDA = 5

/** Idle delay before the band settles back to its base speed and forward direction. */
const SETTLE_DELAY = 0.35

const [TS_MIN, TS_MAX] = MARQUEE.velocityClamp

function Phrase() {
  return (
    <>
      {WORDS.map((word) => (
        <span key={word} className="shrink-0">
          {word}
          <span className="mx-[0.3em] inline-block text-red/30">&#9733;</span>
        </span>
      ))}
    </>
  )
}

/**
 * One full width of the loop. Two of these sit side by side and both translate
 * left by exactly their own width, so the second is always covering the gap the
 * first leaves behind.
 */
function Strip() {
  return (
    <div data-marquee-strip className="flex shrink-0 flex-nowrap whitespace-nowrap">
      {Array.from({ length: PHRASES_PER_STRIP }, (_, i) => (
        <Phrase key={i} />
      ))}
    </div>
  )
}

/**
 * 06 — MARQUEE BAND.
 *
 * Ghost type on cream: SHAKE ★ SMASH ★ SAUCE, barely there. It is texture, not
 * content, so it is aria-hidden and unselectable.
 *
 * The one trick: the loop's timeScale is driven by scroll velocity — faster
 * scroll spins it faster, scrolling up runs it backwards (negative timeScale),
 * and when the page stops moving it eases back to 1 going forward. Velocity is
 * read from a page-length ScrollTrigger, never a window scroll listener, because
 * Lenis owns scroll. Under reduced motion nothing animates at all: the strips
 * render at x:0, which is also the zero-JS state.
 */
export default function Marquee() {
  const root = useRef<HTMLElement | null>(null)

  useGSAP(
    () => {
      if (prefersReducedMotion()) return

      const el = root.current
      if (!el) return

      // Queried off the section rather than a selector string so the tween can
      // never reach a strip belonging to some other band on the page.
      const strips = Array.from(el.querySelectorAll<HTMLElement>('[data-marquee-strip]'))
      if (!strips.length) return

      const loop = gsap.to(strips, {
        xPercent: -100,
        repeat: -1,
        ease: 'none',
        duration: MARQUEE.baseDurationSec,
      })

      // A repeat:-1 tween played in reverse stops dead when its playhead reaches 0.
      // Park the playhead an exact whole number of cycles in so a negative
      // timeScale has hours of runway and the seek lands at cycle progress 0.
      loop.totalTime(MARQUEE.baseDurationSec * 200)

      let target = 1
      let current = 1

      const settle = gsap.delayedCall(SETTLE_DELAY, () => {
        target = 1
      })
      settle.pause()

      ScrollTrigger.create({
        trigger: document.documentElement,
        start: 0,
        end: 'max',
        onUpdate: (self) => {
          const speed = gsap.utils.clamp(
            TS_MIN,
            TS_MAX,
            1 + Math.abs(self.getVelocity()) / VELOCITY_SCALE,
          )
          // direction is 1 scrolling down, -1 scrolling up — the band follows it.
          target = self.direction * speed
          settle.restart(true)
        },
      })

      // Damped chase, not a tween per scroll frame. `current` is deliberately not
      // clamped: it has to pass through 0 to flip direction without a snap.
      const tick = (_time: number, deltaMs: number) => {
        if (Math.abs(current - target) < 0.001) {
          if (current !== target) {
            current = target
            loop.timeScale(current)
          }
          return
        }
        current = damp(current, target, DAMP_LAMBDA, Math.min(deltaMs, 50) / 1000)
        loop.timeScale(current)
      }

      gsap.ticker.add(tick)
      // Ticker callbacks are not collected by the gsap context — remove it by hand.
      return () => {
        gsap.ticker.remove(tick)
      }
    },
    { scope: root },
  )

  return (
    <section
      ref={root}
      id={SECTION_ID.marquee}
      className="relative flex h-[34vh] min-h-[168px] w-full select-none items-center overflow-hidden bg-cream md:h-[60vh]"
    >
      <div
        aria-hidden="true"
        className="display flex w-max shrink-0 flex-nowrap items-center text-blush-ink"
        style={{ fontSize: 'clamp(3rem, 11vw, 11rem)', lineHeight: 1 }}
      >
        <Strip />
        <Strip />
      </div>
    </section>
  )
}
