'use client'

import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'

let registered = false
if (typeof window !== 'undefined' && !registered) {
  registered = true
  gsap.registerPlugin(ScrollTrigger, useGSAP)
  // Lenis is the scroll owner; ScrollTrigger must not also listen to resize-scroll.
  ScrollTrigger.config({ ignoreMobileResize: true })
  gsap.defaults({ ease: 'power2.out' })
}

export { gsap, ScrollTrigger, useGSAP }

export const EASE = {
  out: 'expo.out',
  inout: 'power3.inOut',
  heavy: 'power4.out',
} as const

export const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const invLerp = (a: number, b: number, v: number) => clamp01((v - a) / (b - a))

/** Map a global 0–1 timeline progress onto a [start, end] beat window. */
export const beat = (p: number, window: readonly [number, number] | number[]) =>
  invLerp(window[0], window[1], p)

/** Frame-rate independent damping (drei's `damp`, inlined so scenes stay light). */
export function damp(current: number, target: number, lambda: number, dt: number) {
  return lerp(current, target, 1 - Math.exp(-lambda * dt))
}

/** Ease used for layer separation — food has mass, so it decelerates. */
export const easeHeavy = (t: number) => 1 - Math.pow(1 - clamp01(t), 3)

/**
 * Smootherstep — zero velocity AND zero acceleration at both ends.
 *
 * This is the separation curve measured off the reference film: the layers do
 * not snap away and they do not arrive with a bump. They ease out of rest,
 * travel at an even rate through the middle, and settle without overshoot.
 */
export const easeSeparate = (x: number) => {
  const t = clamp01(x)
  return t * t * t * (t * (t * 6 - 15) + 10)
}
export const easeOut = (t: number) => 1 - Math.pow(1 - clamp01(t), 4)
