'use client'

import { useEffect, useState } from 'react'

/**
 * "The user is about to scroll" — one shared deferral signal.
 *
 * The WebGL stage and the frame sequence are the two heavy payloads on this
 * page, and neither is needed above the fold: the hero is a static image and
 * scene 01 does not start until 100vh. Both defer to the first scroll intent
 * (wheel, touch, key, scroll) or the next idle period, whichever lands first,
 * so they never compete with the hero image for first-load bandwidth.
 */
export function useScrollIntent(): boolean {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (ready) return
    let idle: number | undefined
    const fire = () => setReady(true)

    const opts = { passive: true, once: true } as const
    window.addEventListener('wheel', fire, opts)
    window.addEventListener('touchstart', fire, opts)
    window.addEventListener('keydown', fire, opts)
    window.addEventListener('scroll', fire, opts)

    const ric = window.requestIdleCallback
    if (typeof ric === 'function') idle = ric(fire, { timeout: 2500 })
    else idle = window.setTimeout(fire, 1200)

    return () => {
      window.removeEventListener('wheel', fire)
      window.removeEventListener('touchstart', fire)
      window.removeEventListener('keydown', fire)
      window.removeEventListener('scroll', fire)
      if (idle === undefined) return
      if (typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idle)
      else window.clearTimeout(idle)
    }
  }, [ready])

  return ready
}
