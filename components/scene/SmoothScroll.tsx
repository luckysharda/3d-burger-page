'use client'

import Lenis from 'lenis'
import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { gsap, ScrollTrigger } from '@/lib/gsap'
import { LENIS } from '@/lib/scroll-map'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import { invalidateStage } from './frame'

/**
 * One scroll owner.
 *
 * Lenis drives the page; ScrollTrigger listens to it and never installs its own
 * native scroll listener. GSAP's ticker drives Lenis' RAF so the two share a
 * single frame clock. Under reduced motion Lenis is not started at all — the
 * page becomes an ordinary document scroll.
 */
export default function SmoothScroll({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const lenisRef = useRef<Lenis | null>(null)
  const firstPath = useRef(pathname)

  // The layout persists across a client-side route change, so Lenis is never
  // rebuilt and ScrollTrigger keeps positions measured against the page that
  // just unmounted. Land at the top of the new page and re-measure once.
  useEffect(() => {
    if (pathname === firstPath.current) return
    firstPath.current = pathname
    lenisRef.current?.scrollTo(0, { immediate: true })
    ScrollTrigger.refresh()
  }, [pathname])

  useEffect(() => {
    if (prefersReducedMotion()) {
      ScrollTrigger.refresh()
      return
    }

    const lenis = new Lenis({
      lerp: LENIS.lerp,
      wheelMultiplier: LENIS.wheelMultiplier,
      smoothWheel: LENIS.smoothWheel,
      touchMultiplier: LENIS.touchMultiplier,
      autoRaf: false,
    })

    lenisRef.current = lenis

    if (process.env.NODE_ENV !== 'production') {
      ;(window as unknown as Record<string, unknown>).__lenis = lenis
    }

    const onScroll = () => {
      ScrollTrigger.update()
      invalidateStage()
    }
    lenis.on('scroll', onScroll)

    const raf = (time: number) => lenis.raf(time * 1000)
    gsap.ticker.add(raf)
    gsap.ticker.lagSmoothing(0)

    // anchor links should route through Lenis, not the browser
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement)?.closest?.('a[href^="#"]') as HTMLAnchorElement | null
      if (!a) return
      const id = a.getAttribute('href')!.slice(1)
      const el = id && document.getElementById(id)
      if (!el) return
      e.preventDefault()
      lenis.scrollTo(el, { offset: -80 })
    }
    document.addEventListener('click', onClick)

    // The browser performs its #hash scroll before hydration adds the pin
    // spacers, stranding a deep link viewports short of its target. Re-land it
    // after each refresh — but only until the user scrolls on their own.
    let hashPending = window.location.hash.length > 1
    const cancelHash = () => {
      hashPending = false
    }
    window.addEventListener('wheel', cancelHash, { once: true, passive: true })
    window.addEventListener('touchstart', cancelHash, { once: true, passive: true })
    const settleHash = () => {
      if (!hashPending) return
      const el = document.getElementById(window.location.hash.slice(1))
      if (el) lenis.scrollTo(el, { offset: -80, immediate: true })
    }

    ScrollTrigger.refresh()
    settleHash()

    // Anton arrives after first paint and changes every headline's height, which
    // moves each pin's start. Without this the scenes drift out of their sections.
    let alive = true
    if ('fonts' in document) {
      document.fonts.ready.then(() => {
        if (alive) {
          ScrollTrigger.refresh()
          settleHash()
        }
      })
    }

    return () => {
      alive = false
      window.removeEventListener('wheel', cancelHash)
      window.removeEventListener('touchstart', cancelHash)
      document.removeEventListener('click', onClick)
      gsap.ticker.remove(raf)
      lenis.off('scroll', onScroll)
      lenis.destroy()
      lenisRef.current = null
    }
  }, [])

  return <>{children}</>
}
