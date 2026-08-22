/**
 * thali.ts — the Chaisto Special as data.
 *
 * scripts/build_thali_*.py rectify the client's banner photograph, cut each
 * dish off the plate, rebuild the plate underneath, and render the turntable
 * to a registered frame sequence. This module is the one place the app reads
 * that output, so re-running the pipeline is picked up everywhere at once.
 *
 * The anchors are measured, never guessed: they are where the renderer
 * actually places each dish in the final exploded frame, normalised to the
 * shared crop. Leader lines therefore point at the pixels the scrub paints.
 *
 * DISH NAMES ARE AN INFERENCE and this is deliberately the only place they
 * live — the banner headline reads "राजस्थान की बेजड़…", which fixes the bread,
 * and the rest are read off the photograph. Correct any line here and the page,
 * the alt text and the packing copy all follow. The two least certain are
 * marked `verify` below.
 */
import manifest from '@/public/thali/manifest.json'
import type { FocusRect } from '@/lib/sequence'

export const THALI = {
  frames: manifest.frames,
  /** aspect (w/h) of every frame — one shared crop, so one number */
  aspect: manifest.aspect,
  /** degrees of turntable rotation across the whole scrub */
  spinDeg: manifest.spinDeg,
} as const

export const thaliSrc = (i: number) => `/thali/seq_${String(i).padStart(3, '0')}.avif`

export const THALI_STILL_ASSEMBLED = '/thali/still-assembled.webp'
export const THALI_STILL_EXPLODED = '/thali/still-exploded.webp'

/** Where each resting pose sits inside every frame — the flight's focus rects. */
export const THALI_ASSEMBLED_RECT: FocusRect = manifest.assembledRect
export const THALI_EXPLODED_RECT: FocusRect = manifest.explodedRect
export const THALI_ASSEMBLED_ASPECT = manifest.assembledAspect
export const THALI_EXPLODED_ASPECT = manifest.explodedAspect

type DishCopy = {
  id: keyof typeof manifest.anchors
  label: string
  sub: string
  /** false where the dish is inferred from the photograph rather than named on it */
  certain: boolean
}

const COPY: DishCopy[] = [
  {
    id: 'roti',
    label: 'BEJAD ROTI',
    sub: 'MILLET & WHEAT · GRIDDLE-CHARRED · WHITE BUTTER',
    certain: true, // the banner headline names it
  },
  {
    id: 'lehsun',
    label: 'LEHSUN KI CHUTNEY',
    sub: 'RED GARLIC, POUNDED COARSE',
    certain: true,
  },
  {
    id: 'dahi',
    label: 'DAHI',
    sub: 'SET CURD · MUSTARD & CURRY-LEAF TADKA',
    certain: false, // verify: curd or a thin raita
  },
  {
    id: 'gatte',
    label: 'GATTE KI SABZI',
    sub: 'GRAM-FLOUR DUMPLINGS IN RED GRAVY',
    certain: false, // verify: gatte, or a kofta curry
  },
  {
    id: 'hari',
    label: 'HARI CHUTNEY',
    sub: 'CORIANDER, MINT, GREEN CHILLI',
    certain: true,
  },
]

/**
 * Each dish, with the measured anchor the callout hangs off. `side` is which
 * way the leader runs: dishes on the right half of the frame get right-hand
 * labels, so no line ever crosses the plate.
 */
export const DISHES = COPY.map((d) => {
  const a = manifest.anchors[d.id]
  return {
    ...d,
    nx: a.nx,
    ny: a.ny,
    nxRight: a.nxRight,
    nxLeft: a.nxLeft,
    side: (a.nx >= 0.5 ? 'right' : 'left') as 'left' | 'right',
  }
})

/** Alt text for the stills, built from the same names so it can never drift. */
export const THALI_ALT = `A Chaisto Rajasthani thali: ${DISHES.map((d) =>
  d.label.toLowerCase(),
).join(', ')}, on a dark teal platter`
