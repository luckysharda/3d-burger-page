'use client'

import { useRef } from 'react'
import { ScrollTrigger, useGSAP } from '@/lib/gsap'
import { NAV, SECTION_ID } from '@/lib/scroll-map'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import BadgeMark from '@/components/brand/BadgeMark'
import Wordmark from '@/components/brand/Wordmark'
import PillButton from '@/components/ui/PillButton'

const LINKS = [
  { label: 'MENU', href: `#${SECTION_ID.lineup}` },
  { label: 'CONCEPT', href: `#${SECTION_ID.stack}` },
  { label: 'LOCATION', href: `#${SECTION_ID.footer}` },
] as const

/**
 * The cream band.
 *
 * It stays paper over every section, black ones included — that hard contrast
 * strip riding on top of the dark scenes is the identity, so it is never made
 * transparent over the hero.
 *
 * Past 100vh it condenses to 60px, hides on a committed scroll down and comes
 * straight back on any scroll up. Under reduced motion none of that runs: the
 * bar is simply always there at full height. The markup is complete without
 * JavaScript — every link is a real anchor.
 */
export default function Nav() {
  const navRef = useRef<HTMLElement | null>(null)
  // Set by useGSAP; keyboard focus inside a hidden bar has to bring it back.
  const revealRef = useRef<() => void>(() => {})

  useGSAP(
    () => {
      const el = navRef.current
      if (!el || prefersReducedMotion()) return

      let hidden = false
      let condensed = false

      const setHidden = (next: boolean) => {
        if (next === hidden) return
        hidden = next
        el.style.transform = next ? 'translateY(-100%)' : 'translateY(0%)'
      }

      const setCondensed = (next: boolean) => {
        if (next === condensed) return
        condensed = next
        if (next) {
          el.style.setProperty('--nav-current-h', `${NAV.heightShort}px`)
          el.style.boxShadow = '0 1px 0 0 var(--rule)'
        } else {
          el.style.removeProperty('--nav-current-h')
          el.style.boxShadow = 'none'
        }
      }

      revealRef.current = () => setHidden(false)

      /**
       * No trigger element — this reads the page scroll itself. Lenis drives it
       * through the scrollerProxy, so there is no native scroll listener here.
       */
      const st = ScrollTrigger.create({
        start: 0,
        end: 'max',
        onUpdate: (self) => {
          const past = self.scroll() > window.innerHeight * NAV.shrinkAfterVh
          setCondensed(past)

          if (!past) {
            setHidden(false)
            return
          }
          // A committed downward push clears the bar; a drift leaves it alone.
          if (self.direction === 1 && self.getVelocity() > NAV.hideVelocity) setHidden(true)
          else if (self.direction === -1) setHidden(false)
        },
      })

      // Deep links can land past 100vh, so settle the state before the first scroll.
      setCondensed(st.scroll() > window.innerHeight * NAV.shrinkAfterVh)

      return () => {
        st.kill()
        revealRef.current = () => {}
        el.style.transform = ''
        el.style.boxShadow = ''
        el.style.removeProperty('--nav-current-h')
      }
    },
    { scope: navRef },
  )

  return (
    <nav
      ref={navRef}
      aria-label="Primary"
      data-nav
      onFocusCapture={() => revealRef.current()}
      className="fixed inset-x-0 top-0 z-50 w-full border-b border-[var(--rule)] bg-paper"
      style={{
        height: 'var(--nav-current-h, var(--nav-h))',
        willChange: 'transform',
        transition: [
          `transform ${NAV.transitionMs}ms var(--ease-inout)`,
          `height ${NAV.transitionMs}ms var(--ease-inout)`,
          `box-shadow ${NAV.transitionMs}ms var(--ease-inout)`,
        ].join(', '),
      }}
    >
      <div className="shell flex h-full items-center justify-between gap-2 sm:gap-4 md:gap-6">
        {/* Lockup. The wordmark is the only shrinkable thing in the bar, so any
            squeeze at 320px scales it down instead of pushing the pill out. */}
        <a
          href={`#${SECTION_ID.hero}`}
          aria-label="All Star Burgers — back to top"
          className="flex min-h-11 min-w-0 items-center gap-2 text-ink sm:gap-2.5 md:gap-3"
        >
          <BadgeMark
            size={44}
            className="h-8 w-8 shrink-0 sm:h-10 sm:w-10 md:h-11 md:w-11"
          />
          <Wordmark className="h-[10px] w-auto sm:h-3 md:h-3.5" />
        </a>

        <div className="flex shrink-0 items-center gap-5 md:gap-7 lg:gap-9">
          <ul className="hidden items-center gap-6 md:flex lg:gap-8">
            {LINKS.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  className="label text-[var(--ink-60)] transition-colors duration-[var(--d-fast)] ease-[var(--ease-out)] hover:text-ink"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>

          <PillButton
            href={`#${SECTION_ID.lineup}`}
            className="min-h-11 shrink-0 text-[length:var(--t-micro)] tracking-[0.14em] sm:text-[length:var(--t-label)] sm:tracking-[0.16em]"
          >
            ORDER NOW
          </PillButton>
        </div>
      </div>
    </nav>
  )
}
