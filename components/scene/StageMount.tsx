'use client'

import dynamic from 'next/dynamic'
import { useScrollIntent } from '@/lib/scroll-intent'

/**
 * three.js is by far the largest thing this page ships, and nothing above the
 * fold needs it — the hero is a static image. The canvas mounts on the shared
 * scroll-intent signal (see lib/scroll-intent.ts), which also gates the frame
 * sequence, so neither competes with the hero image for first-load bandwidth.
 *
 * The box scenes sit ~450vh down the page, which is plenty of scroll for the
 * chunk to arrive. Under reduced motion nothing is pinned; the scenes render
 * their static end state after the same deferral.
 */
const Stage = dynamic(() => import('./Stage'), { ssr: false })

export default function StageMount() {
  const ready = useScrollIntent()
  return ready ? <Stage /> : null
}
