'use client'

import Lenis from 'lenis'
import { useEffect } from 'react'
import { gsap, ScrollTrigger } from '@/lib/gsap'
import { LENIS } from '@/lib/scroll-map'
import { prefersReducedMotion } from '@/lib/reduced-motion'
import { invalidateStage } from './Stage'

/**
 * One scroll owner.
 *
 * Lenis drives the page; ScrollTrigger listens to it and never installs its own
 * native scroll listener. GSAP's ticker drives Lenis' RAF so the two share a
 * single frame clock. Under reduced motion Lenis is not started at all — the
 * page becomes an ordinary document scroll.
 */
export default function SmoothScroll({ children }: { children: React.ReactNode }) {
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

    ScrollTrigger.refresh()

    // Anton arrives after first paint and changes every headline's height, which
    // moves each pin's start. Without this the scenes drift out of their sections.
    let alive = true
    if ('fonts' in document) {
      document.fonts.ready.then(() => {
        if (alive) ScrollTrigger.refresh()
      })
    }

    return () => {
      alive = false
      document.removeEventListener('click', onClick)
      gsap.ticker.remove(raf)
      lenis.off('scroll', onScroll)
      lenis.destroy()
    }
  }, [])

  return <>{children}</>
}
