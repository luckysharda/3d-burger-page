'use client'

import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'

/**
 * three.js is by far the largest thing this page ships, and nothing above the
 * fold needs it — the hero is a static image. So the canvas is not part of the
 * first load at all: it mounts on the first scroll intent, or when the browser
 * next goes idle, whichever happens first.
 *
 * Scene 01 does not start until 100vh, which gives the chunk a full viewport of
 * scrolling to arrive. Under reduced motion nothing is pinned, so we mount on
 * idle exactly the same way and the scenes render their static end state.
 */
const Stage = dynamic(() => import('./Stage'), { ssr: false })

export default function StageMount() {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (ready) return
    let idle: number | undefined
    const mount = () => setReady(true)

    const opts = { passive: true, once: true } as const
    window.addEventListener('wheel', mount, opts)
    window.addEventListener('touchstart', mount, opts)
    window.addEventListener('keydown', mount, opts)
    window.addEventListener('scroll', mount, opts)

    const ric = window.requestIdleCallback
    if (typeof ric === 'function') idle = ric(mount, { timeout: 2500 })
    else idle = window.setTimeout(mount, 1200)

    return () => {
      window.removeEventListener('wheel', mount)
      window.removeEventListener('touchstart', mount)
      window.removeEventListener('keydown', mount)
      window.removeEventListener('scroll', mount)
      if (idle === undefined) return
      if (typeof window.cancelIdleCallback === 'function') window.cancelIdleCallback(idle)
      else window.clearTimeout(idle)
    }
  }, [ready])

  return ready ? <Stage /> : null
}
