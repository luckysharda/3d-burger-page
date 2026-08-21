'use client'

import { useRef } from 'react'
import { gsap, ScrollTrigger, useGSAP, EASE } from '@/lib/gsap'
import { REVEAL, SECTION_ID } from '@/lib/scroll-map'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import DisplayHeading from '@/components/ui/DisplayHeading'
import Eyebrow from '@/components/ui/Eyebrow'
import MenuCard from '@/components/ui/MenuCard'
import { MENU } from '@/lib/menu'

/** ORDER NOW drops you at the footer, where the address and the phone number live. */
const ORDER_HREF = `#${SECTION_ID.footer}`

/**
 * 05 — THE LINEUP.
 *
 * A printed menu board, not a deck of floating cards: the grid's only decoration
 * is the 1px hairline in its gutters, made by a 1px gap over a --rule background
 * with cream cells sitting on top. Internal rules only — no frame.
 *
 * 1 column under 640, 2 to 1023, 3 above. Six items divide evenly into all three,
 * so no row is ever ragged.
 *
 * Motion: headline masks, the eyebrow rule draws, then the cards batch in at
 * y:32 with their photos easing off a 1.06 scale. Under reduced motion the setup
 * returns before a single gsap.set runs, which leaves the server markup — already
 * the end state — exactly as rendered. The same is true with JS switched off.
 */
export default function Lineup() {
  const root = useRef<HTMLElement | null>(null)
  const head = useRef<HTMLDivElement | null>(null)
  const grid = useRef<HTMLUListElement | null>(null)

  useGSAP(
    () => {
      if (prefersReducedMotion()) return

      const headEl = head.current
      const gridEl = grid.current
      if (!headEl || !gridEl) return

      // A fresh object per tween — ScrollTrigger writes onto the vars it is handed.
      const headST = () => ({ trigger: headEl, start: 'top 82%', once: true })

      // Looked up off headEl rather than by scoped selector text, so these tweens
      // can never reach a [data-mask-line] belonging to another section.
      const pick = (sel: string) => Array.from(headEl.querySelectorAll<HTMLElement>(sel))

      gsap.from(pick('[data-mask-line]'), {
        clipPath: 'inset(100% 0 0 0)',
        yPercent: 12,
        stagger: REVEAL.headlineStagger,
        ease: 'expo.out',
        duration: 0.9,
        scrollTrigger: headST(),
      })

      gsap.from(pick('[data-eyebrow-rule]'), {
        scaleX: 0,
        transformOrigin: 'left center',
        duration: 0.6,
        ease: 'expo.out',
        scrollTrigger: headST(),
      })

      gsap.from(pick('[data-lineup-lede]'), {
        autoAlpha: 0,
        y: 14,
        duration: 0.7,
        delay: 0.18,
        ease: EASE.out,
        scrollTrigger: headST(),
      })

      const cards = Array.from(gridEl.querySelectorAll<HTMLElement>('[data-menu-card]'))
      if (cards.length === 0) return

      const mediaOf = (el: Element) => el.querySelector<HTMLElement>('[data-card-img]')
      const mediaIn = (els: readonly Element[]) =>
        els.map(mediaOf).filter((n): n is HTMLElement => n !== null)

      gsap.set(cards, { y: 32, autoAlpha: 0 })
      gsap.set(mediaIn(cards), { scale: 1.06, transformOrigin: '50% 50%' })

      // Deep link straight to the footer: the board is already past the viewport
      // and nothing will ever cross the trigger line. Land it in its end state.
      if (gridEl.getBoundingClientRect().bottom < 0) {
        gsap.set(cards, { y: 0, autoAlpha: 1 })
        gsap.set(mediaIn(cards), { scale: 1 })
        return
      }

      const reveal = (batch: Element[]) => {
        gsap.to(batch, {
          y: 0,
          autoAlpha: 1,
          duration: 0.8,
          ease: EASE.out,
          stagger: REVEAL.cardsStagger,
          overwrite: true,
        })
        const media = mediaIn(batch)
        if (media.length > 0) {
          gsap.to(media, {
            scale: 1,
            duration: 1.1,
            ease: EASE.out,
            stagger: REVEAL.cardsStagger,
            overwrite: true,
          })
        }
      }

      ScrollTrigger.batch(cards, {
        start: 'top 88%',
        once: true,
        onEnter: reveal,
        // arriving from below (back button, jump link) reveals just the same
        onEnterBack: reveal,
      })
    },
    { scope: root },
  )

  return (
    <section
      ref={root}
      id={SECTION_ID.lineup}
      aria-label="The lineup"
      className="relative w-full bg-cream text-ink"
      style={{ paddingBlock: 'clamp(80px, 12vh, 160px)' }}
    >
      <div className="shell">
        <div ref={head} className="flex w-full flex-col items-center text-center">
          <Eyebrow numeral="05" tone="dark" className="w-full max-w-[22rem] justify-center">
            MENU BOARD
          </Eyebrow>

          <DisplayHeading
            as="h2"
            size="mega"
            lines={['THE LINEUP.']}
            className="mt-[clamp(18px,2.6vw,36px)] w-full text-center"
          />

          <p
            data-lineup-lede
            className="body-copy mt-[clamp(16px,2vw,28px)] max-w-[44ch] text-[var(--ink-60)]"
          >
            Six things on the board. Nothing sits under a heat lamp.
          </p>
        </div>

        <ul
          ref={grid}
          className="mt-[clamp(44px,7vh,96px)] grid w-full grid-cols-1 gap-px bg-[var(--rule)] sm:grid-cols-2 lg:grid-cols-3"
        >
          {MENU.map((item) => (
            <li
              key={item.slug}
              className="flex bg-cream"
              style={{ padding: 'clamp(20px, 2.2vw, 32px)' }}
            >
              <MenuCard item={item} orderHref={ORDER_HREF} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
