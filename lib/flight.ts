'use client'

/**
 * flight.ts — the single persistent burger's slot registry.
 *
 * Phase 2's rule: ONE burger across the whole page. Sections stop owning their
 * own canvases; instead each marks a DOM box (a "slot") the burger should
 * occupy while that section owns it, and components/scene/BurgerFlight.tsx
 * flies the one canvas between those boxes as the user scrolls.
 *
 * The registry is deliberately dumb — a Map written by ref callbacks — because
 * the flight controller re-measures getBoundingClientRect every tick anyway:
 * live rects are the ground truth that keeps the burger glued to pinned,
 * transformed and resized layouts alike.
 */

export type FlightSlotId =
  | 'hero'
  | 'smash'
  | 'stack'
  | 'combo'
  /* /special — the Chaisto Special thali */
  | 'thaliHero'
  | 'thaliSpin'
  | 'thaliSpread'
  | 'thaliPack'

const slots = new Map<FlightSlotId, HTMLElement>()

/** Ref callback registering a section's burger box with the flight layer. */
export function flightSlotRef(id: FlightSlotId) {
  return (el: HTMLElement | null) => {
    if (el) slots.set(id, el)
    else slots.delete(id)
  }
}

export function flightSlot(id: FlightSlotId): HTMLElement | null {
  return slots.get(id) ?? null
}

/**
 * Static fallbacks (the hero still, The Stack's annotated still) carry
 * data-flight-fallback="<slot id>". They are the no-JS / reduced-motion /
 * pre-decode truth; BurgerFlight fades one out only once the exact frame that
 * section needs has decoded and the live canvas is painting it.
 */
export const FALLBACK_ATTR = 'data-flight-fallback'
