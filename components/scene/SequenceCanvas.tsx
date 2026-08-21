'use client'

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react'
import { clamp01 } from '@/lib/gsap'
import { useScrollIntent } from '@/lib/scroll-intent'
import { framesOf, subscribeFrames } from './sequence-store'

/**
 * Scroll-scrubbed image sequence on a plain 2D canvas — the brief's §6.3
 * pattern, fed by frames cut from the client's reference film.
 *
 * Why not WebGL: sixty frames as GPU textures is >100MB of VRAM for something
 * a 2D context composites for free. The one-canvas rule is about WebGL
 * contexts; this is not one. Frames live in the shared sequence-store, so the
 * two scenes that scrub the same film pay for it once.
 *
 * Smoothness: a scrub lands between frames, so the draw paints floor(f) at
 * full alpha and ceil(f) at the fractional alpha on top — two drawImage calls
 * erase the stepping between adjacent rotated frames on a slow scroll. A draw
 * that lands on a frame still in flight walks to the nearest decoded
 * neighbour rather than blocking.
 *
 * Loading starts on the shared scroll-intent signal (the one that also defers
 * the WebGL stage), never at module scope — the hero image owns first-load
 * bandwidth.
 */

export type SequenceHandle = {
  /** draw the sequence at progress p ∈ [0,1] */
  draw: (p: number) => void
}

type Props = {
  storeKey: string
  frames: number
  src: (i: number) => string
  /** progress rendered as soon as frames arrive (the no-scroll state) */
  initial?: number
  className?: string
}

const SequenceCanvas = forwardRef<SequenceHandle, Props>(function SequenceCanvas(
  { storeKey, frames, src, initial = 0, className },
  ref,
) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const lastP = useRef(initial)
  const intent = useScrollIntent()

  const paint = useCallback(() => {
    const c = canvas.current
    if (!c || c.width === 0) return
    const ctx = c.getContext('2d')
    if (!ctx) return
    const loaded = framesOf(storeKey, frames)
    if (!loaded.some(Boolean)) return

    const f = clamp01(lastP.current) * (frames - 1)
    const nearest = (want: number) => {
      for (let d = 0; d < frames; d++) {
        if (loaded[want - d]) return want - d
        if (loaded[want + d]) return want + d
      }
      return -1
    }
    const i0 = nearest(Math.floor(f))
    const i1 = nearest(Math.ceil(f))
    if (i0 < 0) return

    ctx.clearRect(0, 0, c.width, c.height)
    ctx.globalAlpha = 1
    ctx.drawImage(loaded[i0]!, 0, 0, c.width, c.height)
    if (i1 !== i0 && loaded[i1]) {
      ctx.globalAlpha = f - Math.floor(f)
      ctx.drawImage(loaded[i1]!, 0, 0, c.width, c.height)
      ctx.globalAlpha = 1
    }
  }, [storeKey, frames])

  useImperativeHandle(
    ref,
    () => ({
      draw: (p: number) => {
        lastP.current = p
        paint()
      },
    }),
    [paint],
  )

  useEffect(() => {
    if (!intent) return
    return subscribeFrames(storeKey, frames, src, paint)
  }, [intent, storeKey, frames, src, paint])

  // keep the backing store at DPR resolution for the box the canvas occupies
  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const ro = new ResizeObserver(() => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = Math.round(c.clientWidth * dpr)
      const h = Math.round(c.clientHeight * dpr)
      if (w > 0 && h > 0 && (c.width !== w || c.height !== h)) {
        c.width = w
        c.height = h
        paint()
      }
    })
    ro.observe(c)
    return () => ro.disconnect()
  }, [paint])

  return <canvas ref={canvas} aria-hidden="true" className={className} />
})

export default SequenceCanvas
