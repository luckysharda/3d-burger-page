'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useRef, type MouseEvent } from 'react'
import { ScrollTrigger, useGSAP } from '@/lib/gsap'
import { NAV, SECTION_ID } from '@/lib/scroll-map'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import BadgeMark from '@/components/brand/BadgeMark'
import Wordmark from '@/components/brand/Wordmark'
import PillButton from '@/components/ui/PillButton'

/**
 * These three point at sections of `/`. The bar is global, so the hash alone
 * is only correct while the home page is mounted — see `sectionHref` below.
 */
const LINKS = [
  { label: 'MENU', hash: SECTION_ID.lineup },
  { label: 'CONCEPT', hash: SECTION_ID.stack },
  { label: 'LOCATION', hash: SECTION_ID.footer },
] as const

const LINK_CLASS =
  'label transition-colors duration-[var(--d-fast)] ease-[var(--ease-out)] hover:text-ink'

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

  const pathname = usePathname()
  const onHome = pathname === '/'
  const onSpecial = pathname.startsWith('/special')

  /**
   * A bare `#the-lineup` is a dead click anywhere but `/`: nothing on the page
   * owns that id, so SmoothScroll's delegated handler finds no target, skips
   * preventDefault, and the browser just rewrites the hash. Off home the links
   * therefore carry the route.
   */
  const sectionHref = (hash: string) => (onHome ? `#${hash}` : `/#${hash}`)

  /**
   * …and a cross-route hash has to be a full document load. SmoothScroll only
   * settles `#hash` on mount; on a client-side push it lands the new page at
   * the top instead, so a router navigation to /#the-lineup would arrive
   * nowhere near the menu. next/link skips its push once the click is
   * defaultPrevented, which is the escape hatch the PillButton needs. Plain
   * anchors already navigate this way. Modifier clicks are left alone so
   * cmd-click still opens a tab.
   */
  const hardNav = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    window.location.assign(sectionHref(SECTION_ID.lineup))
  }

  // One lockup, two possible destinations — the markup must not fork.
  const lockup = (
    <>
      <BadgeMark size={44} className="h-8 w-8 shrink-0 sm:h-10 sm:w-10 md:h-11 md:w-11" />
      <Wordmark className="h-[10px] w-auto sm:h-3 md:h-3.5" />
    </>
  )
  const lockupClass = 'flex min-h-11 min-w-0 items-center gap-2 text-ink sm:gap-2.5 md:gap-3'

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
            squeeze at 320px scales it down instead of pushing the pill out.
            On `/` it is the scroll-to-top anchor and stays a plain hash so
            Lenis owns the move; anywhere else it is a route change, and a
            route with no hash is the one navigation the client router handles
            correctly here — SmoothScroll re-lands and re-measures on it. */}
        {onHome ? (
          <a href={`#${SECTION_ID.hero}`} aria-label="Chaisto — back to top" className={lockupClass}>
            {lockup}
          </a>
        ) : (
          <Link href="/" aria-label="Chaisto — home" className={lockupClass}>
            {lockup}
          </Link>
        )}

        <div className="flex shrink-0 items-center gap-5 md:gap-7 lg:gap-9">
          {/* The list appears a breakpoint earlier than its contents: SPECIAL
              is the new dish and earns a phone-width slot, the three section
              links still need md before they fit beside the pill at 320. */}
          <ul className="hidden items-center gap-6 sm:flex lg:gap-8">
            <li>
              <Link
                href="/special"
                aria-current={onSpecial ? 'page' : undefined}
                className={`${LINK_CLASS} relative inline-flex items-center pr-2.5 ${
                  onSpecial ? 'text-ink' : 'text-[var(--ink-60)]'
                }`}
              >
                SPECIAL
                <span className="sr-only"> (new)</span>
                {/* A 5px orange square, not a dot: radius 0 is the house rule
                    and the CTA pill owns the only 4px on the page. It is
                    absolutely positioned inside the static pr-2.5 gutter, and
                    rendered unconditionally, so the marker costs the bar
                    exactly zero layout. */}
                <span
                  aria-hidden="true"
                  className="absolute top-0 right-0 h-[5px] w-[5px] bg-orange"
                />
              </Link>
            </li>

            {LINKS.map((link) => (
              <li key={link.hash} className="hidden md:block">
                <a href={sectionHref(link.hash)} className={`${LINK_CLASS} text-[var(--ink-60)]`}>
                  {link.label}
                </a>
              </li>
            ))}
          </ul>

          <PillButton
            href={sectionHref(SECTION_ID.lineup)}
            onClick={onHome ? undefined : hardNav}
            className="min-h-11 shrink-0 text-[length:var(--t-micro)] tracking-[0.14em] sm:text-[length:var(--t-label)] sm:tracking-[0.16em]"
          >
            ORDER NOW
          </PillButton>
        </div>
      </div>
    </nav>
  )
}
