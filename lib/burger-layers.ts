/**
 * burger-layers.ts — one shared description of the sandwich.
 *
 * Consumed by:
 *   - components/scene/BurgerLayers.tsx  (WebGL planes)
 *   - components/sections/Stack.tsx      (SVG leader lines + labels)
 *
 * Both read the same `restY` / `explodeY` numbers, so a callout can never
 * drift away from the layer it is pointing at.
 *
 * Coordinate space: normalized "burger units". The assembled sandwich is
 * exactly 1.0 tall and centred on y = 0. Scenes multiply by a world scale.
 */

export type LayerId =
  | 'top-bun'
  | 'cheese-a'
  | 'bacon'
  | 'onions'
  | 'cheese-b'
  | 'patty-a'
  | 'patty-b'
  | 'bottom-bun'

type LayerSpec = {
  id: LayerId
  /** file basename in /public/burger */
  src: string
  /** natural pixel size of the cutout — used for the plane aspect ratio */
  px: { w: number; h: number }
  /** how far the stack descends after this layer, in px of the source art */
  restStep: number
  /** offset at full explode, as a fraction of assembled burger height (brief §01) */
  explodePct: number
  /** z rotation at full explode, degrees */
  rotZ: number
  /** depth offset so the perspective camera produces real parallax on the dolly */
  z: number
  /** annotation shown in The Stack — omit for layers we don't call out */
  callout?: { label: string; sub: string; side: 'left' | 'right' }
}

/**
 * Layer art is cut from a single exploded-burger photograph, so the eight
 * pieces share one light direction and one grade. Order is top → bottom.
 */
const SPEC: LayerSpec[] = [
  {
    id: 'top-bun',
    src: 'layer-01-top-bun',
    px: { w: 834, h: 292 },
    restStep: 168,
    explodePct: 0.46,
    rotZ: 1.2,
    z: 0.42,
    callout: { label: 'SESAME BRIOCHE CROWN', sub: 'BUTTERED · GRIDDLE-TOASTED', side: 'right' },
  },
  {
    id: 'cheese-a',
    src: 'layer-02-cheese-a',
    px: { w: 820, h: 250 },
    restStep: 74,
    explodePct: 0.3,
    rotZ: -0.8,
    z: 0.3,
    callout: { label: 'MELTED AMERICAN', sub: 'FOLDED ON THE FLATTOP', side: 'right' },
  },
  {
    id: 'bacon',
    src: 'layer-03-bacon',
    px: { w: 856, h: 260 },
    restStep: 104,
    explodePct: 0.19,
    rotZ: 1.8,
    z: 0.18,
    callout: { label: 'THICK-CUT BACON', sub: 'PRESSED CRISP, THREE STRIPS', side: 'right' },
  },
  {
    id: 'onions',
    src: 'layer-04-onions',
    px: { w: 886, h: 336 },
    restStep: 128,
    explodePct: 0.11,
    rotZ: -1.4,
    z: 0.06,
    callout: { label: 'FLATTOP ONIONS', sub: 'CHARRED IN BEEF FAT', side: 'right' },
  },
  {
    id: 'cheese-b',
    src: 'layer-05-cheese-b',
    px: { w: 770, h: 235 },
    restStep: 52,
    explodePct: 0.03,
    rotZ: 0.6,
    z: -0.06,
  },
  {
    id: 'patty-a',
    src: 'layer-06-patty-a',
    px: { w: 890, h: 316 },
    restStep: 138,
    explodePct: -0.07,
    rotZ: -1.0,
    z: -0.18,
    callout: { label: 'SMASH BEEF PATTY', sub: 'TWO · 4OZ · LACE-EDGED', side: 'right' },
  },
  {
    id: 'patty-b',
    src: 'layer-07-patty-b',
    px: { w: 854, h: 303 },
    restStep: 100,
    explodePct: -0.18,
    rotZ: 0.9,
    z: -0.3,
  },
  {
    id: 'bottom-bun',
    src: 'layer-08-bottom-bun',
    px: { w: 842, h: 290 },
    restStep: 0,
    explodePct: -0.28,
    rotZ: 0,
    z: -0.42,
    callout: { label: 'TOASTED HEEL', sub: 'BUTTER-SEARED, EDGE TO EDGE', side: 'right' },
  },
]

/** Assembled height in source pixels: every step plus the last layer's full height. */
const ASSEMBLED_PX =
  SPEC.reduce((sum, l) => sum + l.restStep, 0) + SPEC[SPEC.length - 1].px.h

/** Widest layer — the burger's bounding width, in units where height = 1. */
const WIDEST_PX = Math.max(...SPEC.map((l) => l.px.w))

export type BurgerLayer = LayerSpec & {
  index: number
  /** plane width in burger units (height 1.0 = assembled sandwich) */
  w: number
  /** plane height in burger units */
  h: number
  /** centre-y at rest, burger units, assembled stack centred on 0 */
  restY: number
  /** centre-y at full explode, burger units */
  explodeY: number
  /** rotation at full explode, radians */
  rotZRad: number
}

import { EXPLODE_GAIN } from './scroll-map'

export const LAYERS: BurgerLayer[] = (() => {
  // walk top → bottom accumulating steps, then re-centre the whole stack on y = 0
  let cursorTop = 0
  const raw = SPEC.map((l) => {
    const centre = cursorTop + l.px.h / 2
    cursorTop += l.restStep
    return centre
  })
  const half = ASSEMBLED_PX / 2
  return SPEC.map((l, index) => {
    const restY = (half - raw[index]) / ASSEMBLED_PX
    return {
      ...l,
      index,
      w: l.px.w / ASSEMBLED_PX,
      h: l.px.h / ASSEMBLED_PX,
      restY,
      explodeY: restY + l.explodePct * EXPLODE_GAIN,
      rotZRad: (l.rotZ * Math.PI) / 180,
    }
  })
})()

export const BURGER = {
  /** aspect of the assembled sandwich's bounding box (w / h) */
  aspect: WIDEST_PX / ASSEMBLED_PX,
  /** widest layer in burger units */
  width: WIDEST_PX / ASSEMBLED_PX,
  /** vertical extent once fully exploded, in burger units (top edge → bottom edge) */
  explodedTop: Math.max(...LAYERS.map((l) => l.explodeY + l.h / 2)),
  explodedBottom: Math.min(...LAYERS.map((l) => l.explodeY - l.h / 2)),
} as const

export const EXPLODED_HEIGHT = BURGER.explodedTop - BURGER.explodedBottom

/** Centre of the exploded bounding box in burger units — it is NOT y = 0. */
export const EXPLODED_CENTER = (BURGER.explodedTop + BURGER.explodedBottom) / 2

/**
 * Aspect (w / h) of the fully exploded stack. The Stack section gives its media
 * slot exactly this ratio, so the rendered burger fills the slot edge to edge and
 * the SVG/DOM callouts can be positioned in plain percentages of that same box.
 */
export const EXPLODED_ASPECT = BURGER.width / EXPLODED_HEIGHT

/** The six layers The Stack annotates, in top→bottom order. */
export const CALLOUTS = LAYERS.filter((l) => l.callout).map((l) => ({
  id: l.id,
  label: l.callout!.label,
  sub: l.callout!.sub,
  side: l.callout!.side,
  /** y of the layer centre when exploded, as a 0–1 fraction of the exploded bounding box (0 = top) */
  ny: (BURGER.explodedTop - l.explodeY) / EXPLODED_HEIGHT,
  /** x of the layer's right edge, as a 0–1 fraction of the exploded bounding box (0 = left) */
  nxRight: 0.5 + l.w / 2 / BURGER.width,
  nxLeft: 0.5 - l.w / 2 / BURGER.width,
}))

export const LAYER_SRC = (l: BurgerLayer, ext: 'webp' | 'png' = 'webp') =>
  `/burger/${l.src}.${ext}`
