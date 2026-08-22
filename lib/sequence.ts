/**
 * sequence.ts — the reference film as data.
 *
 * scripts/build_sequence.py cuts the client's turntable film (the chicken
 * sandwich slowly rotating while its ingredients separate) into registered
 * alpha frames and writes manifest.json next to them. This module is the one
 * place the app reads that manifest, so a re-run of the pipeline is picked up
 * by every consumer at once.
 *
 * The callout positions are not guessed: they are read off the film's own
 * annotated ending — the y of each printed label, mapped into the exploded
 * still's box — so The Stack points where the original designer pointed.
 */
import manifest from '@/public/sequence/manifest.json'

export const SEQ = {
  frames: manifest.frames,
  /** aspect (w/h) of every sequence frame — one shared crop, so one number */
  aspect: manifest.aspect,
} as const

export const seqSrc = (i: number) => `/sequence/seq_${String(i).padStart(3, '0')}.avif`

export const STILL_EXPLODED = '/sequence/still-exploded.webp'
export const STILL_ASSEMBLED = '/sequence/still-assembled.webp'

/** aspect (w/h) of the exploded still The Stack annotates */
export const EXPLODED_ASPECT = manifest.explodedAspect

/** aspect (w/h) of the assembled still (frame 0's own crop) */
export const ASSEMBLED_ASPECT = manifest.assembledAspect

/**
 * Where the two resting poses sit inside every registered frame, normalized
 * 0-1 (the alpha bbox at threshold 24 of seq_000 / seq_061). The flight layer
 * uses these as "focus" rects: the hero frames the assembled pose tightly,
 * The Stack the exploded pose, and the scrub scenes the full union frame — so
 * the one canvas can land pixel-true in slots of three different aspects.
 */
export type FocusRect = { x: number; y: number; w: number; h: number }
export const FULL_RECT: FocusRect = { x: 0, y: 0, w: 1, h: 1 }
export const ASSEMBLED_RECT: FocusRect = { x: 0.0079, y: 0.1734, w: 0.9842, h: 0.7405 }
export const EXPLODED_RECT: FocusRect = { x: 0.1092, y: 0.0495, w: 0.5579, h: 0.94 }

/** the film's own ingredient list, top → bottom */
const LABELS: { id: string; label: string; sub: string }[] = [
  { id: 'crown', label: 'BRIOCHE BUN', sub: 'BUTTERED · GRIDDLE-TOASTED' },
  { id: 'mayo-a', label: 'SPICY MAYO', sub: 'HOUSE-WHIPPED, PLENTY' },
  { id: 'lettuce', label: 'LETTUCE', sub: 'SHREDDED COLD' },
  { id: 'pickles', label: 'PICKLES', sub: 'CRINKLE-CUT · BRINED CRISP' },
  { id: 'cheese', label: 'AMERICAN CHEESE', sub: 'MELTED TO THE EDGE' },
  { id: 'chicken', label: 'CRISPY CHICKEN', sub: 'BUTTERMILK-BRINED FILLET' },
  { id: 'mayo-b', label: 'SPICY MAYO', sub: 'BOTH SIDES. ALWAYS.' },
  { id: 'heel', label: 'BUN BASE', sub: 'TOASTED, EDGE TO EDGE' },
]

export const CALLOUTS = manifest.callouts.map((c, i) => ({
  ...LABELS[Math.min(i, LABELS.length - 1)],
  ny: c.ny,
  nxRight: c.nxRight,
}))
